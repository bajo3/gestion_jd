/** Abre la camara o la galeria segun el boton (el atributo capture fuerza la camara en el celular). */
export function openPicker(input: HTMLInputElement | null, camera: boolean) {
  if (!input) return;
  if (camera) input.setAttribute("capture", "environment");
  else input.removeAttribute("capture");
  input.click();
}
