/* SINIY: fuente única de promociones para /404.html y /promociones.html.
 * Directriz permanente: cada nueva promoción aprobada por Dav debe registrarse aquí.
 * No publicar ofertas de ejemplo ni precios no aprobados.
 * Formato: { title, description, price, image, startsAt, endsAt, active }
 * price e image opcionales; image debe ser una ruta absoluta del sitio.
 * startsAt/endsAt: ISO 8601 con zona -05:00, opcionales. active debe ser true.
 */
const SINIY_PROMOTIONS = [{ title:"Navidad corporativa SINIY", description:"Regalos personalizados para empleados y clientes: llaveros metálicos, mugs, termos y kits empresariales. Cotizaciones por volumen.", price:"Mug blanco desde $11.000/und. (48+ unidades; sujeto a confirmación)", active:true, href:"/material-pop/?utm_source=web&utm_medium=owned&utm_campaign=navidad_empresarial" }];
(function () {
  const section = document.querySelector("[data-promotions]");
  if (!section) return;
  const now = Date.now();
  const offers = SINIY_PROMOTIONS.filter(p => p.active === true && (!p.startsAt || Date.parse(p.startsAt) <= now) && (!p.endsAt || Date.parse(p.endsAt) >= now));
  if (!offers.length) return;
  const grid = document.createElement("div");
  grid.className = "offers-grid";
  const element = (tag, text, cls) => { const node = document.createElement(tag); if (text) node.textContent = text; if (cls) node.className = cls; return node; };
  offers.forEach(p => {
    const card = element("article", "", "offer");
    if (p.image && p.image.startsWith("/") && !p.image.startsWith("//")) { const img = element("img"); img.src = p.image; img.alt = p.title; img.loading = "lazy"; card.append(img); }
    const body = element("div", "", "offer-body");
    body.append(element("span", "Promoción vigente", "tag"), element("h3", p.title), element("p", p.description));
    if (p.price) body.append(element("strong", p.price, "offer-price"));
    if (p.endsAt) body.append(element("p", "Válida hasta " + new Date(p.endsAt).toLocaleDateString("es-CO", {timeZone:"America/Bogota"}), "fine"));
    const link = element("a", "Quiero esta promoción", "btn lime");
    link.href = p.href && p.href.startsWith("/") && !p.href.startsWith("//") ? p.href : "https://wa.me/573237028814?text=" + encodeURIComponent("Hola SINIY, quiero información sobre la promoción: " + p.title);
    body.append(link); card.append(body); grid.append(card);
  });
  section.replaceChildren(grid);
})();
