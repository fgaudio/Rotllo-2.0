# Modelo de negocio: cobrar a los locales y premiar a quien recomienda Rotllo

> Fecha: 2026-12-03. Estado: **propuesta para discutir**. Todavía no hay nada programado.
> Las cifras marcadas como *supuesto* son estimaciones mías y hay que comprobarlas con locales reales.
> Relacionado: `docs/competencia.md` (gastos de gestión) y `docs/adr/003-entradas-ticketeras-y-stripe-connect.md`.

## 1. La pregunta

Hasta ahora, Rotllo gana dinero de dos maneras: los locales pagan por visibilidad (perfil, planes destacados, imagen para Instagram) y, desde la v2, con los gastos de gestión de las entradas (tarifa A).

La idea nueva es que **los locales y sus empleados recomienden Rotllo**. La primera propuesta fue:

> «En los bares, cobrar 1 € por cada mesa que haya pagado o usado Rotllo, y que ese euro sea para el empleado».

Tu intuición es correcta: **el boca a boca del camarero, del RRPP o de quien está en la barra vale mucho**, porque habla cada noche con el público que nos interesa. Pero la fórmula, tal como está, tiene fallos. Este documento explica por qué y propone otra.

## 2. Por qué «1 € por mesa para el empleado» no funciona

| Problema | Qué pasa en la práctica |
|---|---|
| **Premia a clientes que el bar ya tenía** | La mesa ya está sentada. Si el camarero le dice «escanea esto», el bar paga 1 € por un cliente que no ha traído Rotllo. El dueño lo ve enseguida y se da de baja. |
| **¿Quién pone el euro?** | Si lo paga el bar, es un coste sin beneficio (punto anterior). Si lo paga el cliente, es un recargo en la cuenta, y eso espanta a la gente joven. Si lo paga Rotllo, no tenemos de dónde: en un bar Rotllo no cobra nada por mesa. |
| **Rotllo no cobra en los bares** | «Pagar con Rotllo» en la mesa es otro negocio: pagar la cuenta con el móvil, como hacen Sunday o Qamarero. Hay que conectarse al TPV de cada bar y competir con el datáfono (0,75-1,5 % por pago). No es lo nuestro, al menos ahora. |
| **La mesa no mide nada** | Una mesa de 2 y una de 8 cuentan igual. Y un plan no siempre es una mesa: un concierto, una ruta o un intercambio de idiomas no tienen mesas. |
| **Incentiva lo que no toca** | El camarero ganaría por hacer que la gente pulse un botón en el bar, no por traer gente nueva ni por que se queden en la app. |
| **Pagar a empleados de otro** | Si Rotllo paga dinero a los empleados de un bar sin que el dueño lo sepa, el dueño lo vive como algo a sus espaldas. Además, para Hacienda es un ingreso que el empleado tiene que declarar (las propinas ya tributan en el IRPF como rendimientos del trabajo). |

**La clave:** hay que separar dos cosas que la idea original mezcla.

1. **Lo que Rotllo vende al local:** gente nueva que llega a su plan. Eso lo paga el local.
2. **Lo que el empleado hace por Rotllo:** traer usuarios nuevos a la app. Eso lo paga Rotllo, de su presupuesto de marketing, porque le ahorra anuncios.

## 3. Lo que hay en el mercado

| Quién | Cómo cobra o premia | Lo que aprendemos |
|---|---|---|
| **TheFork** | Cobra al restaurante por cada comensal que llega con una reserva hecha en la app: entre 1,50 y 5 €, normalmente 3-4 € (dato de un competidor, orientativo). Gasto medio: 27 € por comensal | **Los locales ya aceptan pagar por cliente traído**, si se puede comprobar que lo trajo la app. |
| **Discotecas y RRPP** (Fourvenues Pro y similares) | El RRPP tiene su propio enlace o lista. El programa cuenta quién entra por cada RRPP, hace un ranking y calcula su comisión. La comisión la paga la discoteca | **En la noche ya existe la cultura de «cobro por persona que traigo»**. No hay que inventarla: hay que medirla. No he encontrado cifras fiables de cuánto cobra un RRPP por persona; hay que preguntarlo. |
| **Sunday, Qamarero** | Pagar la cuenta con un QR en la mesa | Es el negocio que haría falta para «pagar con Rotllo» en un bar. Lo descartamos por ahora. |
| **Uber, Cabify, Glovo** | Códigos de invitación: premio cuando el invitado hace su primer viaje o pedido, no al descargar la app | **Se premia la primera acción real, no la descarga.** Así se evitan las cuentas falsas. |
| **Erasmus Life y similares** | Embajadores que traen gente a cambio de entradas o descuentos | **Premiar con planes, no solo con dinero**, funciona muy bien con gente joven. |

**El sector en cifras:**

- Gasto en un bar tradicional: **15-18 € por persona**; en un gastrobar, unos 35 €. El 43 % de la gente gasta entre 10 y 20 € por visita.
- La hostelería tiene la **rotación de personal más alta de España (~64 %)**: los camareros cambian mucho de local. Por eso el premio tiene que ser **de la persona**, no del puesto: si se va a otro bar, se lleva su código.
- En el verano de 2025, los bares de Valencia facturaron un 15 % menos a pesar del récord de turistas. **Los locales buscan clientes**, y eso es lo que vende Rotllo.

## 4. La propuesta: «Rotllo Crew»

### 4.1 Cómo funciona

1. **El local se apunta a Crew desde su panel** e invita a su equipo (camareros, RRPP, gente de la puerta). Nada se hace a espaldas del dueño.
2. **Cada persona del equipo recibe un código y un QR personal** (por ejemplo, `rotllo.app/i/marta-lola`), que puede poner en la cuenta, en un posavasos, en su Instagram o decirlo de palabra.
3. Quien se registra con ese código queda **«traído por»** esa persona y ese local.
4. **El premio llega cuando el usuario nuevo se activa**, no cuando se descarga la app. Activarse significa que, en sus primeros 30 días, hace «Me apunto» en un plan **y va** (lo confirma con el QR del local en la puerta). Da igual de qué local sea el plan.
5. El empleado ve en su panel cuánta gente ha traído y qué ha ganado. **Nunca ve nombres**, solo números (privacidad).

### 4.2 Qué gana cada uno

| Quién | Qué gana | Quién lo paga |
|---|---|---|
| **El empleado** | **1,50 € por usuario activado**, en saldo Rotllo (entradas, planes y consumiciones en locales de Rotllo). Premios extra: 10 activados al mes = una entrada gratis; los 3 mejores del mes en Valencia, 50 € | Rotllo (marketing) |
| **El local** | Cada 30 usuarios activados por su equipo = **1 mes del plan Pro gratis**. Y su local aparece como «local Crew» en el mapa | Rotllo (deja de cobrar ese mes) |
| **El usuario nuevo** | Su primer plan con ventaja: sin gastos de gestión en su primera entrada, o una consumición de bienvenida si el local la ofrece | Rotllo, o el local si quiere |

**¿Por qué saldo y no dinero?** Al principio, porque:
- Es más sencillo legalmente. Pagar dinero a empleados de otras empresas tiene consecuencias fiscales que hay que estudiar con la gestoría.
- El saldo se gasta **dentro de Rotllo**: el camarero se convierte en usuario y el dinero vuelve a otro local.
- Para Rotllo cuesta menos de lo que vale (un descuento en gastos de gestión no es dinero que salga de la caja).

Más adelante, si la gestoría da el OK, se puede ofrecer cobrar en dinero a partir de 20 €.

### 4.3 Lo que cobra Rotllo a los locales

Con Crew, los ingresos siguen saliendo de los locales y de las entradas, nunca de los empleados ni de recargos en la mesa:

| Producto | Precio (*supuesto*) | Para quién |
|---|---|---|
| **Gratis** | 0 € | Perfil y planes. Es necesario para que el feed tenga planes. |
| **Pro** | 29-39 €/mes | Planes destacados, imagen de Instagram con su marca, estadísticas (clics, apuntados, quién vino), lista de «Me apunto» |
| **Pago por resultado** (opción en lugar de Pro) | **1 € por persona nueva** que llega al local desde Rotllo y lo confirma en la puerta | Bares que prefieren no pagar una cuota fija. Es la versión buena del «euro por mesa» |
| **Destacar un plan** | 5-15 € por plan | Para un evento concreto (Fallas, una fiesta) |
| **Entradas (v2)** | Tarifa A: 4 % + 1,60 € por entrada, lo paga el comprador | Discotecas y eventos con entrada (ADR-003) |

**«Persona nueva que llega desde Rotllo»** tiene que ser comprobable, o el local no se fiará:
- La persona hizo «Me apunto» **antes de llegar** (al menos 1 hora antes y lejos del local). Si lo hace sentada en la mesa, no cuenta.
- Lo confirma en la puerta o en la barra con el QR del local.
- Solo cuenta **su primera visita a ese local en 90 días**. Los clientes habituales no se cobran.

Así, lo que paga el local y lo que gana el empleado **no se pisan**: el empleado no puede ganar dinero «fichando» a clientes de su propio bar, porque esa persona no cuenta como traída por Rotllo.

## 5. Ejemplo: Bar Lola, en Ruzafa (local inventado)

**El bar:** 3 camareros, unas 600 mesas al mes y 16 € de gasto medio por persona.

### Con la idea original (1 € por mesa)

- Si la mitad de las mesas «usa Rotllo»: **300 € al mes** que paga el bar.
- Casi todas esas mesas ya estaban en el bar. El dueño paga 300 € por clientes que ya tenía.
- **Resultado:** el bar se da de baja al segundo mes.

### Con Crew + Pro

**Mes 1.** Marta, camarera, pone su QR en la cuenta con el texto «¿Buscas plan para el finde? Rotllo». *Supuestos:*

| Paso | Personas |
|---|---|
| Ven el QR | 1.200 |
| Se registran con el código de Marta (5 %) | 60 |
| Se activan: van a un plan en 30 días (40 %) | 24 |

- **Marta** gana 24 × 1,50 € = **36 € de saldo**, más una entrada gratis por pasar de 10.
- **Bar Lola** paga Pro (39 €). Gracias a Rotllo le llegan **40 personas nuevas**, comprobadas en la puerta, que gastan 40 × 16 € = **640 €**. Por cada euro que paga, factura 16.
- **Rotllo** ingresa 39 € de Bar Lola y gasta ~50 € en premios (36 € de Marta, más la entrada gratis). Pierde unos 11 € ese mes, pero **gana 24 usuarios activos** que no le han costado anuncios.

**¿Le sale a cuenta a Rotllo pagar 1,50 € por usuario?**
- Con los números del ADR-003, Rotllo gana unos **0,35 € al mes por usuario** solo con las entradas (345 € con 1.000 usuarios). Son **~4 € al año**.
- Un usuario de Crew que cuesta 1,50-2 € **se paga solo en 4-6 meses**, sin contar lo que pagan los locales.
- Conseguir un usuario activo con anuncios en Instagram suele costar más (*supuesto*: 3-10 €; hay que medirlo con una campaña pequeña).

### Con pago por resultado (en lugar de Pro)

- 40 personas nuevas × 1 € = **40 € al mes**. Si un mes Rotllo no le trae a nadie, no paga nada.
- Es lo que pedía la idea original, pero **cobrando solo por gente nueva y comprobada**.

### En una discoteca

- Los RRPP ya cobran de la discoteca por persona que traen. **Rotllo no se mete en esa comisión**: le da a cada RRPP su enlace y el local ve en su panel quién vende más (como Fourvenues).
- Con la venta propia (v2), el RRPP puede ganar además un **20 % de lo que Rotllo gana limpio** en cada entrada vendida con su enlace: ~0,25 € de los ~1,26 € de una entrada de 15 €. Sale del margen de Rotllo, no del precio.
- Si la persona es nueva en Rotllo y se activa, el RRPP también suma su 1,50 € de Crew.

## 6. Tamaño del mercado en Valencia (*supuestos, a comprobar*)

No he encontrado el número oficial de bares de la ciudad. Se puede sacar del **Censo de Actividades Económicas 2025** del Ayuntamiento (pendiente). Hasta entonces:

| | Cifra (*supuesto*) |
|---|---|
| Locales que encajan con Rotllo (bares de copas y tardeo, discotecas, salas, locales con actividades) | ~1.500 |
| Locales en Rotllo el primer año (5 %) | 75 |
| De ellos, en Pro o pago por resultado (30 %) | ~22 |
| Ingresos de locales | 22 × 35 € ≈ **770 €/mes** |
| Empleados en Crew (3 por local) | ~225 |
| Usuarios activados por Crew (5 por empleado al mes) | ~1.100/mes |
| Coste de Crew (1,50 €/usuario + premios) | ~2.000 €/mes |

**Conclusión:** en el primer año, **Crew no es una fuente de ingresos; es la forma más barata de conseguir usuarios**. El dinero llega por dos vías: los locales pagan Pro cuando ven que Rotllo les trae gente, y la venta de entradas crece cuando hay usuarios. Hay que ponerle un **tope mensual al gasto en premios** (por ejemplo, 500 € al mes al principio) e ir subiéndolo si el número de usuarios activos crece.

## 7. Riesgos y cómo frenarlos

| Riesgo | Freno |
|---|---|
| **Cuentas falsas** para cobrar premios | El premio solo se paga cuando el usuario va a un plan y lo confirma en la puerta. Además: teléfono verificado y un máximo de 100 activados por empleado al mes |
| **El empleado se registra a sí mismo** o a su familia con varias cuentas | Un usuario por teléfono. Revisar patrones raros: muchas altas desde el mismo móvil o confirmaciones siempre en el mismo local |
| **El dueño no quiere** que su equipo «venda» otra app | Crew solo se activa si el local lo activa |
| **Camareros pesados** con la app | Material discreto (QR en la cuenta, posavasos) y un texto que deje claro que es opcional |
| **Hacienda:** premios en dinero a empleados de otros | Empezar con saldo Rotllo. Antes de pagar en dinero, hablarlo con la gestoría (va en la misma reunión que la de IVA y Verifactu del ADR-003) |
| **Privacidad (RGPD):** saber quién trajo a quién | El empleado y el local solo ven números, nunca nombres. Explicarlo en la política de privacidad |
| **El euro por persona lo pagan locales que no lo ven** | Panel claro: «Este mes te trajimos 40 personas nuevas. Aquí tienes cuándo vino cada una (sin nombres)» |

## 8. Cómo ir paso a paso (encaja con el ADR-003)

| Paso | Qué se hace | Cuándo |
|---|---|---|
| **0. Validar** | Hablar con 10 bares y 5 RRPP de Valencia: ¿pagarían 1 € por persona nueva comprobada? ¿Cuánto cobra hoy un RRPP por persona? ¿Su equipo se apuntaría a Crew? | Ya, antes de programar nada |
| **1. Medir quién trae a quién** | Códigos de invitación y una columna `invitado_por` en los perfiles. Sin premios todavía: solo medir | Con el login |
| **2. «Me apunto» + QR en la puerta** | Comprobar que la persona va de verdad. Ya está previsto como siguiente paso | Paso 2 del ADR-003 |
| **3. Crew con saldo** | Panel del empleado, premios en saldo y tope mensual | Con 20 o más locales activos |
| **4. Pago por resultado y Pro** | Cobrar a los locales con Stripe (suscripción o factura mensual) | Cuando el panel demuestre las visitas |
| **5. Premios en dinero y RRPP en las entradas** | Solo si la gestoría lo aprueba | Con la v2 de entradas |

## 9. Decisiones que tienes que tomar

1. ¿Te convence separar **«el local paga por gente nueva»** de **«Rotllo premia a quien trae usuarios»**?
2. Para los bares, ¿**Pro con cuota fija**, **pago por resultado** o dejar elegir? (Yo dejaría elegir: los bares pequeños prefieren no pagar cuota fija.)
3. ¿Premio en **saldo Rotllo** al principio? (Recomendado.)
4. ¿Hacemos la ronda de validación con 10 bares y 5 RRPP antes de programar nada? (Recomendado.)

## Fuentes

- Comisión de TheFork por comensal (dato de un competidor): [Qamarero, mejores software de reservas 2026](https://qamarero.com/blog/mejores-software-de-reservas-para-restaurantes/) · [Historia de TheFork](https://marketing4ecommerce.net/historia-el-tenedor-the-fork/)
- RRPP y comisiones en la noche: [Fourvenues, gestión de RRPP](https://site.fourvenues.com/en/gestion-rrpp) · [Fourvenues Pro](https://apps.apple.com/es/app/id1574167113) · [Fourvenues, gestión de personal](https://www.fourvenues.com/en/gestion-de-personal)
- Pago en mesa: [Sunday](https://sundayapp.com/en-gb/brand-lp/) · [Qamarero, pedir y pagar](https://qamarero.com/pedir-y-pagar/) · [Comisiones de datáfonos para hostelería](https://sincomisiones.org/datafonos/datafonos-bares-restaurantes-hosteleria)
- Gasto en bares: [Puromarketing, tapeo (2025)](https://www.puromarketing.com/44/216026/como-marketing-estrategico-tapas-aperitivos-revoluciono-gastronomia-tapeo-moderno) · [Bolsamanía, visitas a bares](https://www.bolsamania.com/noticias/empresas/economia--los-espanoles-son-fieles-a-los-bares-pero-reducen-sus-visitas-por-la-inflacion-segun-un-estudio--19250238.html) · [CaixaBank Research, consumo en restauración](https://www.caixabankresearch.com/es/analisis-sectorial/turismo/del-menu-del-dia-al-sabado-noche-patrones-intrasemanales-del-consumo)
- Rotación en hostelería: [Vinetur, crisis de talento 2026](https://www.vinetur.com/2026042899763/la-hosteleria-espanola-afronta-su-mayor-crisis-de-talento.html) · [Guía salarial de Adecco 2026](https://www.adeccogroup.com/-/media/project/adecco-group/adeccogroup/spain-content/2026-press-releases/2026-03-09-ndp-v-guia-salarial-adecco-hosteleria-turismo-2026.pdf)
- Hostelería en Valencia: [The Olive Press, facturación −15 % en 2025](https://www.theolivepress.es/spain-news/2025/09/04/bars-and-restaurants-say-turnover-is-15-down-despite-record-tourist-numbers-in-valencia) · [Fallas 2026](https://www.ultimahora.es/noticias/comunidades/2026/03/20/2593091/hosteleria-valencia-cierra-fallas-facturacion-positivo.html) · [Estadística del Ayuntamiento](https://www.valencia.es/cas/estadistica/anuario-estadistica?capitulo=6)
- Propinas e IRPF: [Economist & Jurist](https://www.economistjurist.es/noticias-juridicas/propinas-como-se-tributan-cuando-se-paga-con-tarjeta-de-credito) · [Cuestiones Laborales](https://www.cuestioneslaborales.es/a-que-trabajadores-corresponde-las-propinas/)
