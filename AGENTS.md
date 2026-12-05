# Directrices permanentes de SINIY

- Por instrucción de Dav, la página de error `404.html` debe funcionar también como escaparate promocional.
- Cada promoción real aprobada por Dav debe añadirse a `promociones-activas.js`, la fuente única de datos que alimenta automáticamente `404.html` y `promociones.html`.
- No publicar promociones, descuentos, precios ni vigencias inventadas. Cuando no haya promociones activas, ambas páginas deben mostrar el estado sin ofertas.
- Usar fechas ISO 8601 con zona horaria de Colombia (-05:00) para las promociones con vigencia definida. No mantener ofertas vencidas visibles.
- Preservar la identidad visual SINIY, usar `/logoblancosiniy.png` y no modificar la carpeta `tarjeta` (tarjetas de clientes).

- Priorizar comercialmente litografía, stickers y POP sublimable; los servicios digitales quedan como complementarios. La navegación principal y las páginas de productos deben guiar a /cotizar/.
- En material POP, priorizar los llaveros metálicos sublimables; excluir la línea Cromo y cuero. No publicar disponibilidad, precios o condiciones no confirmados.
- Mantener cotizaciones bajo pedido con validación de cantidades, medidas, diseño, disponibilidad y plazo; solicitar aprobación de arte y condiciones antes de producción.
- Mantener en funcionamiento las rutas de portafolio, servicios complementarios y tarjetas de clientes. Por instrucción de Dav, deshabilitar temporalmente la zona de pagos y retirar sus accesos de la navegación; conservar la ruta /pagos como aviso informativo sin instrucciones de pago hasta nueva autorización. No incluir información financiera interna en este repositorio público.

- Alojamiento de imágenes POP: utilizar exclusivamente rutas locales de /recursos/pop/ en la web pública; nunca enlazar directamente a la tienda o CDN del proveedor. Cuando falte una fotografía, usar una imagen local identificada como pendiente hasta obtener la referencia correcta.

- Portafolio vivo: registrar cada nuevo proyecto real aprobado en `portafolio-proyectos.js`, con categoría, recurso público y datos personales anonimizados. Montar en las páginas propias el componente `[data-siniy-projects]` por categoría; el portafolio general muestra automáticamente todos los proyectos registrados. Usar interacciones de pila, desplazamiento o perspectiva según el formato, compatibles con cursor, tacto, teclado y movimiento reducido. No atribuir a una empresa encargos realizados por colaboradores individuales. No añadir trabajos a tarjetas de clientes.
- Incluir un enlace visible Inicio en la navegación de todas las páginas propias de SINIY.
