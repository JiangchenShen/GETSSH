use std::collections::VecDeque;

use napi::bindgen_prelude::Utf16String;

const MAX_CHARS: usize = 1_000_000;
const COALESCE_CHARS: usize = 64 * 1024;

enum Chunk {
    Latin1(Vec<u8>),
    Utf16(Vec<u16>),
}

impl Chunk {
    fn new(data: &[u16]) -> Self {
        if data.iter().all(|&unit| unit <= 0xff) {
            Self::Latin1(data.iter().map(|&unit| unit as u8).collect())
        } else {
            Self::Utf16(data.to_vec())
        }
    }

    fn len(&self) -> usize {
        match self {
            Self::Latin1(units) => units.len(),
            Self::Utf16(units) => units.len(),
        }
    }

    fn append(&mut self, data: &[u16]) {
        match self {
            Self::Latin1(units) => {
                if data.iter().all(|&unit| unit <= 0xff) {
                    units.extend(data.iter().map(|&unit| unit as u8));
                } else {
                    let mut wide = Vec::with_capacity(units.len() + data.len());
                    wide.extend(units.iter().map(|&unit| u16::from(unit)));
                    wide.extend_from_slice(data);
                    *self = Self::Utf16(wide);
                }
            }
            Self::Utf16(units) => units.extend_from_slice(data),
        }
    }

    fn shrink_to_fit(&mut self) {
        match self {
            Self::Latin1(units) => units.shrink_to_fit(),
            Self::Utf16(units) => units.shrink_to_fit(),
        }
    }

    fn copy(&self, start: usize, len: usize, into: &mut Vec<u16>) {
        let range = start..start + len;
        match self {
            Self::Latin1(units) => into.extend(units[range].iter().map(|&unit| u16::from(unit))),
            Self::Utf16(units) => into.extend_from_slice(&units[range]),
        }
    }
}

#[napi(object)]
pub struct TerminalOutputRead {
    pub data: Utf16String,
    pub end_offset: f64,
    pub reset: bool,
}

/// A session's replay buffer. Offsets count JavaScript UTF-16 code units, even across chunks.
#[napi]
#[derive(Default)]
pub struct TerminalOutputJournal {
    chunks: VecDeque<Chunk>,
    start: u64,
    end: u64,
}

#[napi]
impl TerminalOutputJournal {
    #[napi(constructor)]
    pub fn new() -> Self {
        Self::default()
    }

    #[napi]
    pub fn append(&mut self, data: Utf16String) -> f64 {
        self.append_units(&data);
        self.end as f64
    }

    #[napi]
    pub fn read(&self, from_offset: Option<f64>, max_chars: Option<f64>) -> TerminalOutputRead {
        let resume = from_offset.filter(|offset| {
            offset.fract() == 0.0 && *offset >= self.start as f64 && *offset <= self.end as f64
        });
        let start = resume.map_or(self.start, |offset| offset as u64);
        let limit = max_chars
            .filter(|value| value.is_finite())
            .map_or(MAX_CHARS, |value| {
                value.clamp(1.0, MAX_CHARS as f64) as usize
            });
        let data = self.read_units(start, limit);
        TerminalOutputRead {
            end_offset: (start + data.len() as u64) as f64,
            data: data.into(),
            reset: resume.is_none(),
        }
    }
}

impl TerminalOutputJournal {
    fn append_units(&mut self, data: &[u16]) {
        if data.is_empty() {
            return;
        }
        self.end += data.len() as u64;

        if data.len() > MAX_CHARS {
            // The old ring drops all previous chunks before keeping this write's tail.
            let mut cut = data.len() - MAX_CHARS;
            if is_low_surrogate(data[cut]) {
                cut += 1;
            }
            self.chunks.clear();
            self.chunks.push_back(Chunk::new(&data[cut..]));
            self.start = self.end - (data.len() - cut) as u64;
            return;
        }

        if let Some(last) = self.chunks.back_mut() {
            if last.len() + data.len() <= COALESCE_CHARS {
                last.append(data);
                self.trim();
                return;
            }
            last.shrink_to_fit();
        }
        self.chunks.push_back(Chunk::new(data));
        self.trim();
    }

    fn trim(&mut self) {
        while self.end - self.start > MAX_CHARS as u64 {
            let Some(first) = self.chunks.pop_front() else {
                break;
            };
            self.start += first.len() as u64;
        }
    }

    fn read_units(&self, start: u64, limit: usize) -> Vec<u16> {
        let mut skip = (start - self.start) as usize;
        // Include one lookahead unit to detect a surrogate pair on a batch boundary.
        let requested = (limit + 1).min((self.end - start) as usize);
        let mut data = Vec::with_capacity(requested);
        for chunk in &self.chunks {
            if data.len() == requested {
                break;
            }
            if skip >= chunk.len() {
                skip -= chunk.len();
                continue;
            }
            let len = (chunk.len() - skip).min(requested - data.len());
            chunk.copy(skip, len, &mut data);
            skip = 0;
        }
        if data.len() > limit {
            let splits_pair =
                limit > 1 && is_high_surrogate(data[limit - 1]) && is_low_surrogate(data[limit]);
            data.truncate(limit - usize::from(splits_pair));
        }
        data
    }
}

fn is_high_surrogate(unit: u16) -> bool {
    (0xd800..=0xdbff).contains(&unit)
}

fn is_low_surrogate(unit: u16) -> bool {
    (0xdc00..=0xdfff).contains(&unit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replays_utf16_and_keeps_pairs_together_when_page_allows() {
        let mut journal = TerminalOutputJournal::new();
        assert_eq!(journal.append(vec![0x1b, 0x00, 0xe9].into()), 3.0);
        assert!(matches!(journal.chunks.front(), Some(Chunk::Latin1(_))));
        assert_eq!(journal.append(vec![0xd83d, 0xde80, 0x4e2d].into()), 6.0);
        let head = journal.read(Some(0.0), Some(4.0));
        assert_eq!(&*head.data, &[0x1b, 0x00, 0xe9]);
        assert_eq!(head.end_offset, 3.0);
        assert!(!head.reset);
        assert_eq!(&*journal.read(Some(3.0), Some(2.0)).data, &[0xd83d, 0xde80]);
        assert_eq!(&*journal.read(Some(3.0), Some(1.0)).data, &[0xd83d]);
        assert_eq!(&*journal.read(Some(4.0), None).data, &[0xde80, 0x4e2d]);
        for invalid in [f64::NAN, f64::INFINITY, -1.0, 0.5, 7.0] {
            let replay = journal.read(Some(invalid), None);
            assert!(replay.reset);
            assert_eq!(replay.data.len(), 6);
        }
    }

    #[test]
    fn trims_complete_chunks_and_keeps_a_safe_tail_of_an_oversized_write() {
        let mut journal = TerminalOutputJournal::new();
        let base = vec![b'a' as u16; COALESCE_CHARS];
        for _ in 0..16 {
            journal.append_units(&base);
        }
        assert_eq!(journal.start, COALESCE_CHARS as u64);
        assert_eq!(journal.end, (16 * COALESCE_CHARS) as u64);
        assert!(journal.read(Some(0.0), None).reset);
        assert!(!journal.read(Some(COALESCE_CHARS as f64), None).reset);

        let old_end = journal.end;
        let mut large = vec![b'y' as u16; MAX_CHARS + 1];
        large[..2].copy_from_slice(&[0xd83d, 0xde80]);
        journal.append_units(&large);
        assert_eq!(journal.start, old_end + 2);
        assert_eq!(&*journal.read(None, None).data, &large[2..]);
        assert_eq!(journal.read(Some(journal.end as f64), None).data.len(), 0);
    }
}
