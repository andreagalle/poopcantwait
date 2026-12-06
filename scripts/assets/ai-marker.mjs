/**
 * Meshy's AI-content marker (docs/ASSET_PIPELINE.md, Provenance): Meshy writes an XMP packet into every image it
 * generates (IPTC DigitalSourceType "trainedAlgorithmicMedia", meshy:AIGenerated, the task id as meshy:ContentID), and
 * its Terms of Use (section 2.4) ask that such identifiers are not removed. An image made by putting several Meshy images
 * together (the HD facade atlas) carries one marker for all of them, with every source's task id.
 */

const FIELDS = {
    aiGenerated: 'meshy:AIGenerated',
    provider: 'meshy:Provider',
    system: 'meshy:System',
    contentId: 'meshy:ContentID',
    info: 'meshy:Info',
    createDate: 'xmp:CreateDate',
    publisher: 'dc:publisher',
    digitalSourceType: 'Iptc4xmpExt:DigitalSourceType'
};

/** The marker's fields from an XMP packet, or null when it has no Meshy marker. */
export function readMarker(xmp) {
    const text = typeof xmp === 'string' ? xmp : (xmp?.toString('utf8') ?? '');
    if (!/meshy:AIGenerated="true"/.test(text)) {
        return null;
    }
    return Object.fromEntries(
        Object.entries(FIELDS).map(([key, name]) => [key, text.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? ''])
    );
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * One XMP packet in Meshy's own form for an image made from the images that carried `markers`: the task ids and the
 * systems of all of them, the latest creation date, and the same AI-content declaration.
 */
export function markerXmp(markers) {
    if (markers.length === 0) {
        throw new Error('no marker to carry');
    }
    const unique = (key) => [...new Set(markers.map((m) => m[key]).filter(Boolean))].join(' ');
    const fields = {
        createDate:
            markers
                .map((m) => m.createDate)
                .sort()
                .at(-1) ?? '',
        publisher: unique('publisher') || 'Meshy',
        digitalSourceType: unique('digitalSourceType'),
        aiGenerated: 'true',
        provider: unique('provider') || 'Meshy',
        system: unique('system'),
        contentId: unique('contentId'),
        info: unique('info')
    };
    const attributes = Object.entries(fields)
        .map(([key, value]) => `${FIELDS[key]}="${escape(value)}"`)
        .join('\n    ');
    return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:xmp="http://ns.adobe.com/xap/1.0/"
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"
    xmlns:meshy="https://www.meshy.ai/ns/aigc/1.0/"
    ${attributes}/>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}
