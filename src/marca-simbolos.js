// Los símbolos de los seis departamentos (Abrinay, 27 dic 2026), en su versión para tamaños chicos: [viewBox, dibujo].
// Los originales, en grande, están en el proyecto (marca-oficina/departamentos). BukoFlow y PanaClaw son sus logos de siempre: no se retocan.
// Los id de los degradados empiezan por «md-» y son únicos: se dibujan UNA vez en la página (marca-deptos.js → montarMarcas) y se usan por referencia.
export const SIMBOLOS = {
  emails: ['60 60 280 280',
    '<defs><linearGradient id="md-emails-pc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1F3F5"/><stop offset="0.5" stop-color="#A7ACB2"/><stop offset="1" stop-color="#5C626A"/></linearGradient></defs><path d="M256.2 200L288 200.0'
    + 'M260.3 220.5L285 229.5M248.6 235.6L276.2 257.0M244.1 256L262.2 280.6M228.1 261.7L244 298.7M216.2 276.5L222.8 310.1M200 271.3L200 314.0M183.8 276.5L177.2 310.1M171.9 261.7L156 298.7M155.9 256L137.8 280.6M151.4 235.6L123.8 257.0M139.7 220.5L115 229.5'
    + 'M143.8 200L112 200.0M139.7 179.5L115 170.5M151.4 164.4L123.8 143.0M155.9 144L137.8 119.4M171.9 138.3L156 101.3M183.8 123.5L177.2 89.9M200 128.7L200 86.0M216.2 123.5L222.8 89.9M228.1 138.3L244 101.3M244.1 144L262.2 119.4M248.6 164.4L276.2 143.0'
    + 'M260.3 179.5L285 170.5" stroke="#C5CAD0" stroke-width="4.5" opacity=".6"/><ellipse cx="200" cy="200" rx="104" ry="132" fill="none" stroke="url(#md-emails-pc)" stroke-width="13"/><path d="M200 86V200H180Z" fill="#FFF1D3"/><path d="M200 86L220 200H200'
    + 'Z" fill="#E2C48D"/><path d="M200 314L180 200H200Z" fill="#6A7078"/><path d="M200 314V200H220Z" fill="#3A3E44"/>'],
  ops: ['60 60 280 280',
    '<defs><linearGradient id="md-ops-pc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1F3F5"/><stop offset="0.5" stop-color="#A7ACB2"/><stop offset="1" stop-color="#5C626A"/></linearGradient>'
    + '<linearGradient id="md-ops-lc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D6FFFA"/><stop offset="0.5" stop-color="#6FD6D0"/><stop offset="1" stop-color="#2B8D91"/></linearGradient></defs>'
    + '<circle cx="200" cy="138" r="62" fill="none" stroke="url(#md-ops-pc)" stroke-width="24"/><path d="M200 102L236 138L200 174L164 138Z" fill="url(#md-ops-lc)"/><path d="M188 208H212V262H256V288H234V304H256V334H188Z" fill="#C5CAD0"/>'],
  sales: ['10 15 380 375',
    '<defs><linearGradient id="md-sales-f" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FEE082"/><stop offset=".4" stop-color="#FDA925"/><stop offset="1" stop-color="#C75A25"/></linearGradient></defs>'
    + '<path fill="url(#md-sales-f)" fill-rule="evenodd" d="M186.8 378.9C138.2 298.2 113 271.3 32.1 213.5L17.1 202.8L17.9 202C18.4 201.5 24.4 197.1 31.2 192.2C111.8 134.8 132.1 113.5 181 35.5C185.1 28.9 188.6 23.2 188.8 22.8C189 22.4 189.3 22 189.6 22'
    + 'L190 22L190 94.4L190 166.9L189.2 171.3C186.5 186.9 174.9 199.5 160.8 202.1L157.3 202.7L160.5 203.3C175.2 206 186.4 218.2 189.3 234.4L190 238.6L190 310.8C190 350.5 189.8 383 189.6 383C189.4 383 188.1 381.1 186.8 378.9ZM208.5 202.5'
    + 'C208.5 103.1 208.6 21.9 208.7 22C208.8 22.2 212 27.2 215.8 33.2C255.4 96.4 277 122.4 315.5 153.5C318.7 156 321.3 158.3 321.4 158.4C321.4 158.6 311.7 158.6 299.8 158.5L278.1 158.2L271.7 152.5C261.2 143 250.5 131 240.6 117.8'
    + 'C237.7 113.9 235.2 110.5 234.9 110.3L234.5 109.8L234.5 148.9L234.5 188L298.1 188L361.6 188L370.9 194.6C376.1 198.2 380.6 201.5 381.1 201.9L382 202.6L371.5 210.1L361.1 217.5L297.3 217.5L233.5 217.5L233.5 280.8L233.5 344.1L225.6 356.4'
    + 'C221.2 363.2 215.9 371.6 213.8 375C211.6 378.4 209.6 381.7 209.2 382.2L208.5 383.2L208.5 202.5ZM163.3 238.9C162.9 237 161.7 233.7 160.6 231.6L158.8 227.8L155.7 224.6L152.6 221.5L148.7 219.6L144.8 217.8L113.8 217.6L82.9 217.5L94.1 225.9'
    + 'C125.8 249.7 144.2 267.6 160.8 291.1L163.8 295.4L163.9 268.9L164 242.5L163.3 238.9ZM143.6 187.4C147.8 186.5 151.4 184.6 155.1 181.1L158.5 177.9L160.5 173.8C161.6 171.6 162.8 168.2 163.3 166.2L164 162.8L164 136.1L164 109.4L159.7 115.3'
    + 'C141.8 139.8 124.8 156.3 93 179.9C87.6 183.9 83 187.3 82.8 187.6L82.3 188L111.6 188L141 188L143.6 187.4Z"/>'],
  marketing: ['0 -9.2 100 100',
    '<path fill="#FF5100" fill-rule="evenodd" d="M73.4 28.6L54.6 50.1L42.7 77.9L67.3 50.6L67.4 47.8L68.1 44.3Z M81 21.8L73.9 28.9L85.6 40.5L67.9 58.3L75.2 65.7L100 40.5Z M74.6 15.5L74.3 15.5L73.8 16L73.6 16.3L73.2 16.6L72.6 17.2L72.6 17.4L67.6 22.4'
    + 'L67.6 22.5L72.1 27L72.2 27L79.1 20Z M25.1 15.3L0 40.3L25.3 65.3L32.3 58.1L14.3 40.3L32.1 22.3Z M59.2 1.7L32.6 28.7L32.6 31.5L31.5 36.3L26.6 51.7L45.6 29.7L50.4 19.4Z M75.9 0.1L52.1 27.2L50.8 31L41.6 43.6L23.9 81.5L48.1 52.5L49.8 47.9L59 35.6Z"/>'],
  delivery: ['60 60 280 280',
    '<defs><linearGradient id="md-delivery-ac" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#D9DDE1"/><stop offset="1" stop-color="#9AA0A7"/></linearGradient><linearGradient id="md-delivery-bc" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#7C838B"/>'
    + '<stop offset="1" stop-color="#4A5058"/></linearGradient><linearGradient id="md-delivery-cc" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#CDD2D7"/></linearGradient>'
    + '<linearGradient id="md-delivery-dc" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#B5BBC2"/><stop offset="1" stop-color="#858C94"/></linearGradient><linearGradient id="md-delivery-ic" x1="0.9" y1="0.1" x2="0.1" y2="1"><stop stop-color="#FF9BE8"/>'
    + '<stop offset="1" stop-color="#561350"/></linearGradient><linearGradient id="md-delivery-jc" x1="0.1" y1="0.1" x2="0.9" y2="1"><stop stop-color="#A83A93"/><stop offset="1" stop-color="#3A0C36"/></linearGradient>'
    + '<linearGradient id="md-delivery-mc" x1="1" y1="1" x2="0" y2="0"><stop stop-color="#C75BB0"/><stop offset="1" stop-color="#7E2670"/></linearGradient><linearGradient id="md-delivery-nc" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#8E2F7C"/>'
    + '<stop offset="1" stop-color="#561350"/></linearGradient></defs><path d="M145.4 94L106 129.3L166.1 129.3Z" fill="#FFB3EC" stroke="#FFB3EC" stroke-width=".5"/><path d="M145.4 94L200 94L166.1 129.3Z" fill="#FFE8FB" stroke="#FFE8FB" stroke-width=".5"/>'
    + '<path d="M200 94L166.1 129.3L233.8 129.3Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width=".5"/><path d="M200 94L254.5 94L233.8 129.3Z" fill="#FFD0F4" stroke="#FFD0F4" stroke-width=".5"/><path d="M254.5 94L233.8 129.3L294 129.3'
    + 'Z" fill="#F07FD6" stroke="#F07FD6" stroke-width=".5"/><path d="M106 129.3L166.1 129.3L200 230Z" fill="#F07FD6" stroke="#F07FD6" stroke-width=".5"/><path d="M166.1 129.3L200 129.3L200 230Z" fill="#FFD9F7" stroke="#FFD9F7" stroke-width=".5"/><path d="'
    + 'M200 129.3L233.8 129.3L200 230Z" fill="#FFB3EC" stroke="#FFB3EC" stroke-width=".5"/><path d="M233.8 129.3L294 129.3L200 230Z" fill="#D65DBB" stroke="#D65DBB" stroke-width=".5"/><path d="M98 150.7L196 255.7L196 326L98 267.1'
    + 'Z" fill="url(#md-delivery-ac)"/><path d="M302 150.7L204 255.7L204 326L302 267.1Z" fill="url(#md-delivery-bc)"/>'],
  fin: ['60 60 280 280',
    '<path d="M150 82L250 82L223.3 124.4L176.7 124.4Z" fill="#DDFFF0" stroke="#DDFFF0" stroke-width=".6"/><path d="M250 82L284 116L242 143.1L223.3 124.4Z" fill="#8FEFC4" stroke="#8FEFC4" stroke-width=".6"/><path d="M284 116L284 284L242 256.8L242 143.1'
    + 'Z" fill="#1FA16E" stroke="#1FA16E" stroke-width=".6"/><path d="M284 284L250 318L223.3 275.5L242 256.8Z" fill="#0A5A3C" stroke="#0A5A3C" stroke-width=".6"/><path d="M250 318L150 318L176.7 275.5L223.3 275.5'
    + 'Z" fill="#0B6444" stroke="#0B6444" stroke-width=".6"/><path d="M150 318L116 284L158 256.8L176.7 275.5Z" fill="#12875A" stroke="#12875A" stroke-width=".6"/><path d="M116 284L116 116L158 143.1L158 256.8'
    + 'Z" fill="#5FE3A8" stroke="#5FE3A8" stroke-width=".6"/><path d="M116 116L150 82L176.7 124.4L158 143.1Z" fill="#B9FBDD" stroke="#B9FBDD" stroke-width=".6"/><path d="M176.7 124.4L223.3 124.4L242 143.1L242 256.8L223.3 275.5L176.7 275.5L158 256.8'
    + 'L158 143.1Z" fill="#5FE3A8" stroke="#5FE3A8" stroke-width=".6"/><path d="M158 143.1L176.7 124.4L223.3 124.4L204 206L158 244Z" fill="#A6F4D0" stroke="#A6F4D0" stroke-width=".6"/><path d="M242 190L242 256.8L223.3 275.5L194 275.5'
    + 'Z" fill="#2FB47F" stroke="#2FB47F" stroke-width=".6"/>'],
};
