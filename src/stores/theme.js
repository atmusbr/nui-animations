import { ref } from "vue";

/**
 * Estado reativo de tema, compartilhado por toda a aplicação.
 * Preenchido por `registerTheme` (cor principal dinâmica, escala de cinza,
 * e o toggle `shadow` do fundo decorativo).
 */
export const theme = ref({
  shadow: true,
  grayscale: false,
});
