# Evaluación de la asistencia comercial

**Conjunto:** seis notas sintéticas con salida de primer borrador y pase de revisión. **Modelo:** GPT-6.2-Sol por Codex CLI 0.171.0-alpha.13.2. **Fecha registrada:** 30 de noviembre de 2026 UTC, 29 de noviembre en CDMX. Protocolo y set fijados en los commits `48a5783` y `a284ee1`, antes de las corridas válidas. [Protocolo](../eval/protocolo.md) · [Salidas](../eval/recorded/)

| Medida | Preparación manual | Primer borrador | Borrador + revisión |
| --- | --- | --- | --- |
| Casos ejecutados | Pendiente de un operador humano | 6 | 6 |
| Mediana hasta obtener el candidato estructurado | Sin medición | 18.19 s | 38.50 s |
| Casos que pasan el control automático completo | Sin medición | 2 de 6 | 3 de 6 |
| Incidencias automáticas en campos críticos | Sin medición | 3 | 2 |
| Preguntas pendientes marcadas como omitidas | Sin medición | 1 | 1 |
| Afirmaciones con ID de catálogo inválido | Sin medición | 0 | 0 |

**Lectura de los textos.** Codex revisó las doce salidas conservadas. Rafael, Omar y Luis ilustran límites del control literal. «Responder» expresa el paso acordado «respuesta», «llamar» expresa la llamada y «sin costo adicional» expresa la duda sobre gratuidad. En Inés ambas corridas trataron una solicitud general de información como necesidad descubierta. Eso amerita revisión humana antes de calificar el lead. Los doce borradores revisados mantuvieron sus afirmaciones sobre el producto dentro de las condiciones de la ficha ficticia. Esta auditoría textual no fue independiente.

El pase de revisión elevó el cumplimiento literal en un caso y aumentó el tiempo de ejecución. Estos seis casos no permiten concluir que existe una mejora general de calidad, tiempo de asesoría o conversión. Las mediciones de CLI incluyen la latencia y excluyen la aprobación final del asesor.

## Reproducir

```sh
npm run eval:replay
npm run eval:record -- rafa
npm run eval:replay -- .eval
npm run eval:manual -- rafa
```

Para una tanda completa, omite el ID en `eval:record`. Para la condición manual, cada operador redacta su JSON con el [esquema](../eval/schema.json) y proporciona su ruta cuando el programa lo solicita. Repite con los seis IDs, conserva orden y exposición y vuelve a correr el replay de `.eval`. Si agrupas todas las condiciones localmente a partir de las salidas grabadas, copia primero los seis JSON registrados a `.eval`. Mantén los datos de operador anónimos.
