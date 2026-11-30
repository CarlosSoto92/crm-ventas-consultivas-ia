# CRM de ventas consultivas con IA

**[Probar la demo](https://carlossoto92.github.io/crm-ventas-consultivas-ia/)** · [Ejecutar en local](#ejecutar-en-local)

Portafolio de **Carlos Soto Santis**. La primera escena muestra cómo atiendo una duda de una familia, verifico qué incluye su membresía y dejo acordado el seguimiento. La IA me ayuda a organizar lo que escuché y a preparar un borrador interno. Yo verifico las condiciones y realizo cada contacto.

## Recorrido de dos minutos

1. Abre **Un beneficio por verificar**. Lucía pregunta si la membresía incluye visitas a domicilio para Rafael. Registra la conversación e identifica quién decide y a quién puedes contactar.
2. Agenda la verificación. Revisa en **Próxima tarea** quién responderá, cuándo y qué falta confirmar. En **Ver notas y borrador interno** puedes contrastar la respuesta con sus fuentes y guardar tu revisión.
3. Para ver el resto de la operación, **De primera llamada a renovación** recorre firma, cobro, posventa y renovación. **Seguimiento sin respuesta** muestra cómo respetar una solicitud de detener contacto.

## Cómo lo adaptaría a un equipo comercial

Trabajaría en el CRM que ya usa el equipo y con la herramienta de IA que la empresa autorice. Empezaría por acordar qué registrar después de cada conversación, qué ficha consultar para verificar una condición y quién se hace cargo del siguiente paso. Probaría el flujo con casos ficticios antes de usarlo en la operación. El asesor realiza cada contacto.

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
