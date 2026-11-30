# CRM de ventas consultivas con IA

**[Probar la demo](https://carlossoto92.github.io/crm-ventas-consultivas-ia/)** · [Ejecutar en local](#ejecutar-en-local)

Portafolio de **Carlos Soto Santis**. El ejercicio lleva una oportunidad de membresía desde la primera llamada hasta la renovación. Carlos define qué preguntas debe responder el diagnóstico, qué evidencia permite avanzar y cómo se mide la cartera. La IA prepara una ficha y un borrador de seguimiento a partir de las notas. El asesor revisa las fuentes y registra su decisión.

## Recorrido de dos minutos

1. Abre **De primera llamada a renovación**. Registra el contacto, confirma las cuatro respuestas del diagnóstico y selecciona una condición de la ficha.
2. Registra firma y cobro simulados. Entrega el expediente, acéptalo como Posventa y activa la membresía.
3. Salta a la revisión de renovación y registra el resultado. El tablero actualiza tareas e indicadores.
4. Abre **Un beneficio por verificar** para comparar primer borrador, revisión y corrección aprobada. **Seguimiento sin respuesta** muestra cómo cerrar o detener el contacto.

La web opera sobre casos y un catálogo ficticios. Las salidas etiquetadas **Corrida grabada** provienen de ejecuciones de Codex CLI. El reloj, los estados, la aprobación de correcciones y la edición del borrador funcionan en el navegador.

## Cómo se diseñó

- [Estudio de Koltin y perfiles de cliente](docs/koltin.md)
- [Manual del funnel y operación de cartera](docs/funnel.md)
- [Evaluación, resultados y límites](docs/evaluacion.md)
- [Scribe/Recovery](https://github.com/CarlosSoto92/scribe-recovery-openai), antecedente público del patrón de correcciones aprobadas. Del CRM Lab privado se reutilizó el patrón conceptual de etapas, tareas y actividades.

El proyecto es un ejercicio independiente de portafolio. Su catálogo, clientes, cadencia y métricas de cartera son ficticios.

## Ejecutar en local

Sirve la raíz del repositorio por HTTP. Por ejemplo, con Python 3:

```sh
python -m http.server 4173 --bind 127.0.0.1
```

Abre `http://127.0.0.1:4173/`. Usa Node.js 22 o superior para ejecutar pruebas y reproducir la evaluación. El replay usa los registros versionados. Una nueva corrida requiere un Codex CLI autenticado que admita el modelo configurado.

```sh
npm test
npm run eval:replay
npm run eval:record -- rafa
```
