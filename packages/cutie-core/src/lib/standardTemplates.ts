/** A standard response processing template core runs (QTI 3 Information Model §2.5.1) */
export type StandardTemplate = 'match_correct' | 'map_response' | 'map_response_point';

/**
 * The standard template an item's response processing names by its URL, or
 * null when it names none core knows. A CC2 template runs as the QTI 3
 * template it is based on.
 */
export function standardTemplate(itemDoc: Document): StandardTemplate | null {
  const url = itemDoc.getElementsByTagName('qti-response-processing')[0]?.getAttribute('template');
  return url ? standardTemplateNamed(url) : null;
}

/**
 * The standard template a template URL names (see standardTemplate), or null
 * when it names none core knows.
 */
export function standardTemplateNamed(url: string): StandardTemplate | null {
  const name = url.split('/').pop()?.replace('.xml', '') || '';
  switch (name) {
    case 'match_correct':
    case 'CC2_match_basic':
    case 'CC2_match':
      return 'match_correct';
    case 'map_response':
    case 'CC2_map_response':
      return 'map_response';
    case 'map_response_point':
      return 'map_response_point';
    default:
      return null;
  }
}
