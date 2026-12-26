const DANGEROUS_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'video',
  'audio',
  'object',
  'embed',
  'animate',
  'animatetransform',
  'animatemotion',
  'set',
  'feimage',
]);
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);
const LOCAL_FRAGMENT_REF = /^#[A-Za-z0-9_.:-]+$/;

/**
 * Strip executable elements, event handlers, external/scheme URIs, and XML entity declarations
 * from plugin SVG icons using the inert HTML5 parser (no XML DTD/ENTITY expansion).
 */
export function sanitizeSVG(svg: string): string {
  if (!svg || typeof svg !== 'string') return '';
  if (/<!(?:doctype|entity)\b/i.test(svg)) return '';

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, 'text/html');
    const root = doc.body.querySelector('svg');
    if (!root) return '';

    if (!root.getAttribute('xmlns')) {
      root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const elements = [root, ...Array.from(root.querySelectorAll('*'))];
    for (const el of elements) {
      if (el !== root && DANGEROUS_TAGS.has(el.tagName.toLowerCase())) {
        el.remove();
        continue;
      }

      for (const attr of Array.from(el.attributes)) {
        const attrName = attr.name.toLowerCase();
        if (attrName.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if (URL_ATTRS.has(attrName)) {
          const trimmed = attr.value.trim();
          if (!LOCAL_FRAGMENT_REF.test(trimmed)) {
            el.removeAttribute(attr.name);
          }
        }
      }
    }

    return new XMLSerializer().serializeToString(root);
  } catch (e) {
    console.error('[PluginBridge] Failed to sanitize SVG:', e);
    return '';
  }
}
