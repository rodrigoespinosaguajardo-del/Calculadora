/* =========================================================================
   CALCULADORA WEB — Lógica en JavaScript vanilla (sin librerías)

   IDEA GENERAL
   ------------
   La calculadora NO interpreta una cadena de texto tipo "2+3*4" (por eso no
   hace falta eval()). En lugar de eso guarda tres piezas de estado:

       valorAcumulado    -> el número que quedó guardado a la izquierda
       operadorPendiente -> la operación que está esperando su segundo número
       valorEnPantalla   -> el número que el usuario está escribiendo ahora

   Cuando el usuario pulsa un operador y ya había otro pendiente, se resuelve
   la operación anterior inmediatamente. Ese es el comportamiento de una
   calculadora física: se evalúa de IZQUIERDA A DERECHA, sin prioridad de
   multiplicación sobre suma.

       2 + 3 × 4  ->  al pulsar "×" ya se calcula 2+3=5, luego 5×4 = 20
       (una calculadora científica daría 14, pero esta no lo es)

   ORGANIZACIÓN DEL ARCHIVO
   ------------------------
     1. Referencias al DOM
     2. Estado de la calculadora
     3. Funciones auxiliares (redondeo y formato)
     4. Entrada de números
     5. Operaciones y cálculo
     6. Acciones especiales (limpiar, borrar, porcentaje)
     7. Actualización de la pantalla
     8. Eventos (ratón y teclado)
   ========================================================================= */

'use strict'; // Modo estricto: avisa de errores silenciosos, como usar variables no declaradas.


/* -------------------------------------------------------------------------
   1. REFERENCIAS AL DOM
   Se guardan una sola vez al cargar la página para no buscarlas cada vez.
   ------------------------------------------------------------------------- */
const pantallaResultado = document.getElementById('pantalla-resultado');
const pantallaOperacion = document.getElementById('pantalla-operacion');
const teclado           = document.getElementById('teclado');


/* -------------------------------------------------------------------------
   2. ESTADO DE LA CALCULADORA
   ------------------------------------------------------------------------- */

/* Máximo de dígitos que se pueden escribir, para que el número no desborde
   la pantalla ni pierda precisión. */
const MAX_DIGITOS = 12;

/* Símbolos "bonitos" para mostrar en la línea de operación.
   Internamente el operador se guarda como '+', '-', '*' o '/'. */
const SIMBOLOS = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷'
};

/* El número que se ve en grande. Se guarda como TEXTO (string) y no como
   número porque hay que distinguir "5" de "5." y de "5.0" mientras se escribe. */
let valorEnPantalla = '0';

/* El operando de la izquierda ya confirmado. null = todavía no hay ninguno. */
let valorAcumulado = null;

/* La operación que espera su segundo número ('+', '-', '*', '/') o null. */
let operadorPendiente = null;

/* true justo después de pulsar un operador o "=".
   Significa: "el siguiente dígito empieza un número nuevo, no se añade al actual". */
let esperandoNuevoValor = false;

/* Texto de la línea pequeña de arriba. */
let textoOperacion = '';

/* true cuando se produjo un error (división entre cero o resultado infinito).
   Mientras esté activo se bloquea la entrada salvo C y ⌫. */
let hayError = false;


/* -------------------------------------------------------------------------
   3. FUNCIONES AUXILIARES
   ------------------------------------------------------------------------- */

/**
 * Corrige los errores de precisión típicos de los decimales binarios.
 * Sin esto, 0.1 + 0.2 daría 0.30000000000000004 en pantalla.
 * toPrecision(12) recorta a 12 cifras significativas y parseFloat elimina
 * los ceros sobrantes del final ("0.300000000000" -> 0.3).
 */
function redondear(numero) {
  return parseFloat(numero.toPrecision(12));
}

/**
 * Convierte un número a texto listo para mostrar.
 * Si es demasiado grande o demasiado pequeño usa notación científica
 * para que no rompa el ancho de la pantalla.
 */
function formatearNumero(numero) {
  const redondeado = redondear(numero);
  const magnitud = Math.abs(redondeado);

  if (magnitud >= 1e12 || (magnitud > 0 && magnitud < 1e-9)) {
    return redondeado.toExponential(6);
  }
  return String(redondeado);
}


/* -------------------------------------------------------------------------
   4. ENTRADA DE NÚMEROS
   ------------------------------------------------------------------------- */

/**
 * Añade un dígito (0-9) al número que se está escribiendo.
 */
function agregarDigito(digito) {
  if (hayError) return; // con un error en pantalla solo se admite C o ⌫

  if (esperandoNuevoValor) {
    // Veníamos de pulsar un operador o "=": este dígito empieza un número nuevo.
    valorEnPantalla = digito;
    esperandoNuevoValor = false;

    // Si el número anterior era el resultado de un "=", limpiamos la línea de
    // operación porque empieza un cálculo desde cero.
    if (operadorPendiente === null) textoOperacion = '';
  } else {
    // Contamos solo los dígitos reales (sin el punto ni el signo).
    const digitosActuales = valorEnPantalla.replace(/[^0-9]/g, '').length;
    if (digitosActuales >= MAX_DIGITOS) return;

    // "0" se reemplaza por el dígito nuevo; en cualquier otro caso se concatena.
    valorEnPantalla = (valorEnPantalla === '0') ? digito : valorEnPantalla + digito;
  }

  actualizarPantalla();
}

/**
 * Añade el punto decimal. Solo puede haber uno por número.
 */
function agregarPunto() {
  if (hayError) return;

  if (esperandoNuevoValor) {
    // Escribir "." al empezar un número da "0."
    valorEnPantalla = '0.';
    esperandoNuevoValor = false;
    if (operadorPendiente === null) textoOperacion = '';
  } else if (!valorEnPantalla.includes('.')) {
    valorEnPantalla += '.';
  }

  actualizarPantalla();
}


/* -------------------------------------------------------------------------
   5. OPERACIONES Y CÁLCULO
   ------------------------------------------------------------------------- */

/**
 * Ejecuta la operación pendiente entre valorAcumulado y el número en pantalla.
 * Devuelve el resultado, o null si hubo un error (y en ese caso ya lo muestra).
 *
 * Aquí está toda la aritmética, hecha a mano con un switch: no se usa eval().
 */
function operar() {
  const numeroIzquierdo = valorAcumulado;
  const numeroDerecho   = Number(valorEnPantalla);
  let resultado;

  switch (operadorPendiente) {
    case '+':
      resultado = numeroIzquierdo + numeroDerecho;
      break;

    case '-':
      resultado = numeroIzquierdo - numeroDerecho;
      break;

    case '*':
      resultado = numeroIzquierdo * numeroDerecho;
      break;

    case '/':
      // CASO ESPECIAL: división entre cero.
      // En JavaScript 5/0 devuelve Infinity en vez de lanzar un error,
      // así que hay que comprobarlo explícitamente antes de dividir.
      if (numeroDerecho === 0) {
        mostrarError('No se puede dividir entre 0');
        return null;
      }
      resultado = numeroIzquierdo / numeroDerecho;
      break;

    default:
      return null;
  }

  // Protección extra: un resultado gigante puede desbordar a Infinity.
  if (!isFinite(resultado)) {
    mostrarError('Resultado fuera de rango');
    return null;
  }

  return redondear(resultado);
}

/**
 * Se llama al pulsar +, −, × o ÷.
 */
function elegirOperador(operador) {
  if (hayError) return;

  if (operadorPendiente !== null && !esperandoNuevoValor) {
    // Ya había una operación a medias y el usuario escribió su segundo número:
    // se resuelve ahora (esto es lo que permite encadenar 2 + 3 × 4).
    const resultado = operar();
    if (resultado === null) return; // hubo error, no seguimos

    valorAcumulado = resultado;
    valorEnPantalla = formatearNumero(resultado);
  } else {
    // Primer operador de la cadena, o el usuario cambió de opinión y pulsó
    // otro operador seguido: en ambos casos el acumulado es el valor actual.
    valorAcumulado = Number(valorEnPantalla);
  }

  operadorPendiente = operador;
  esperandoNuevoValor = true; // el siguiente dígito empieza el segundo número
  textoOperacion = formatearNumero(valorAcumulado) + ' ' + SIMBOLOS[operador];

  actualizarPantalla();
}

/**
 * Se llama al pulsar "=" (o Enter).
 */
function calcularResultado() {
  if (hayError || operadorPendiente === null) return;

  // Guardamos los datos antes de calcular para poder mostrar la expresión completa.
  const expresion = formatearNumero(valorAcumulado) + ' ' +
                    SIMBOLOS[operadorPendiente] + ' ' +
                    valorEnPantalla + ' =';

  const resultado = operar();
  if (resultado === null) return;

  valorEnPantalla = formatearNumero(resultado);
  textoOperacion  = expresion;

  // La cadena termina: se olvida el operador y el acumulado.
  valorAcumulado = null;
  operadorPendiente = null;
  esperandoNuevoValor = true; // si ahora se escribe un dígito, empieza un cálculo nuevo

  actualizarPantalla();
}


/* -------------------------------------------------------------------------
   6. ACCIONES ESPECIALES
   ------------------------------------------------------------------------- */

/**
 * C — Devuelve la calculadora a su estado inicial.
 */
function limpiarTodo() {
  valorEnPantalla = '0';
  valorAcumulado = null;
  operadorPendiente = null;
  esperandoNuevoValor = false;
  textoOperacion = '';
  hayError = false;

  actualizarPantalla();
}

/**
 * ⌫ — Borra el último carácter escrito.
 */
function borrarUltimoDigito() {
  // Si hay un error, lo más útil es reiniciar del todo.
  if (hayError) {
    limpiarTodo();
    return;
  }

  // Después de un operador o un "=" no hay nada "a medias" que borrar.
  if (esperandoNuevoValor) return;

  valorEnPantalla = valorEnPantalla.slice(0, -1);

  // Si nos quedamos sin nada, volvemos a "0".
  if (valorEnPantalla === '' || valorEnPantalla === '-') {
    valorEnPantalla = '0';
  }

  actualizarPantalla();
}

/**
 * % — Convierte el número en pantalla a su valor porcentual (lo divide entre 100).
 * Ejemplo: 50 % -> 0.5
 */
function aplicarPorcentaje() {
  if (hayError) return;

  const resultado = redondear(Number(valorEnPantalla) / 100);
  valorEnPantalla = formatearNumero(resultado);

  // El número ya está completo: si se pulsa un dígito ahora, empieza otro número.
  esperandoNuevoValor = false;

  actualizarPantalla();
}

/**
 * Muestra un mensaje de error y bloquea la entrada hasta que se pulse C o ⌫.
 */
function mostrarError(mensaje) {
  hayError = true;
  valorEnPantalla = mensaje;
  textoOperacion = 'Pulsa C para continuar';

  // Se limpia el estado para que al pulsar C todo empiece de cero.
  valorAcumulado = null;
  operadorPendiente = null;
  esperandoNuevoValor = false;

  actualizarPantalla();
}


/* -------------------------------------------------------------------------
   7. ACTUALIZACIÓN DE LA PANTALLA
   Única función que toca el HTML: el resto solo modifica el estado y llama aquí.
   ------------------------------------------------------------------------- */
function actualizarPantalla() {
  pantallaResultado.textContent = valorEnPantalla;
  pantallaOperacion.textContent = textoOperacion;

  // classList.toggle con un segundo argumento booleano añade o quita la clase.
  pantallaResultado.classList.toggle('pantalla__resultado--error', hayError);
}


/* -------------------------------------------------------------------------
   8. EVENTOS
   ------------------------------------------------------------------------- */

/**
 * Ejecuta una acción especial a partir del nombre guardado en data-accion.
 */
function ejecutarAccion(accion) {
  switch (accion) {
    case 'limpiar':    limpiarTodo();          break;
    case 'borrar':     borrarUltimoDigito();   break;
    case 'porcentaje': aplicarPorcentaje();    break;
    case 'punto':      agregarPunto();         break;
    case 'igual':      calcularResultado();    break;
  }
}

/* --- Clics del ratón / toques en móvil ---------------------------------
   Se usa DELEGACIÓN DE EVENTOS: un único listener en el contenedor del
   teclado en vez de uno por botón. Cuando se pulsa una tecla, el evento
   "sube" hasta el contenedor y ahí se averigua qué botón fue.            */
teclado.addEventListener('click', function (evento) {
  const tecla = evento.target.closest('button');
  if (!tecla) return; // se hizo clic en el hueco entre botones

  const datos = tecla.dataset; // dataset contiene todos los atributos data-*

  if (datos.numero !== undefined) {
    agregarDigito(datos.numero);
  } else if (datos.operador !== undefined) {
    elegirOperador(datos.operador);
  } else if (datos.accion !== undefined) {
    ejecutarAccion(datos.accion);
  }
});

/* --- Teclado físico -----------------------------------------------------
   Se escucha en todo el documento para que funcione sin tener que hacer
   clic antes en la calculadora.                                          */
document.addEventListener('keydown', function (evento) {
  // Se ignoran los atajos del navegador (Ctrl+C, Cmd+R, etc.).
  if (evento.ctrlKey || evento.metaKey || evento.altKey) return;

  const tecla = evento.key;

  if (tecla >= '0' && tecla <= '9') {
    agregarDigito(tecla);

  } else if (tecla === '.' || tecla === ',') {
    // La coma también vale: en muchos teclados el decimal del bloque numérico es ",".
    agregarPunto();

  } else if (tecla === '+' || tecla === '-' || tecla === '*' || tecla === '/') {
    // preventDefault evita que "/" abra la búsqueda rápida en algunos navegadores.
    evento.preventDefault();
    elegirOperador(tecla);

  } else if (tecla === 'Enter' || tecla === '=') {
    // Sin esto, Enter volvería a "pulsar" el último botón que tuvo el foco.
    evento.preventDefault();
    calcularResultado();

  } else if (tecla === 'Backspace') {
    evento.preventDefault();
    borrarUltimoDigito();

  } else if (tecla === 'Escape') {
    limpiarTodo();

  } else if (tecla === '%') {
    aplicarPorcentaje();
  }
});

/* Estado inicial de la pantalla al cargar la página. */
actualizarPantalla();
