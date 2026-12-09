# CLAUDE.md

## Base de datos

- Nunca ejecutes `npm run seed -- --reset` ni borres datos de la base `inventario` sin preguntarme antes; para pruebas usa `inventario_test`.

## Flujo con Jira

- Proyecto Jira: **IN** (Inventario) en `niriun.atlassian.net`. Nunca crees ni modifiques issues en otros proyectos.
- **Épica activa:** IN-7 "Inventario v2". La épica anterior, IN-1 "Inventario v1", está cerrada.
- **Al hacer `/openspec-propose`:** crea una Historia en IN, dentro de la épica activa, con:
  - el resumen del `proposal.md`;
  - criterios de aceptación tomados de los escenarios de las specs (máximo 6);
  - el enlace a `openspec/changes/<cambio>` en GitHub;
  - estado "Por hacer".

  Pídeme confirmación antes de crearla. Después anota la clave (`IN-x`) en el `proposal.md`. Si es la primera historia de la épica, pasa la épica a "En curso".
- **Al iniciar `/openspec-apply-change`:** pasa la historia a "En curso".
- **Cuando los tests pasen y falte mi prueba manual:** pasa la historia a "Pruebas".
- **Al hacer `/openspec-archive-change`:** comenta en la historia un resumen de lo construido, con el enlace al archivo, y pásala a "Listo".
- Usa la clave en los nombres de rama y en los commits, por ejemplo la rama `IN-12-nombre-cambio` y el commit `IN-12: ...`.
