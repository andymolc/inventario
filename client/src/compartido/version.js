/* global __VERSION_APP__ */
// Vite reemplaza __VERSION_APP__ al compilar con la versión del package.json raíz
// (ver client/vite.config.js). Es el único lugar del cliente que usa ese global.
export const VERSION_APP = __VERSION_APP__;
