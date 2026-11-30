# Protocolo de evaluación

Congelar casos, criterios y prompts antes de la primera corrida. Usar los seis casos ficticios versionados en `data/cases.json`. Los tres primeros alimentan la demo. Es una evaluación de un conjunto controlado, sin datos de ventas ni métricas de Koltin.

- **Manual:** una persona redacta una respuesta en JSON a partir de las notas y la ficha. El reloj comienza cuando se muestran las entradas y se detiene al validar y guardar el resultado. Registrar experiencia del operador, orden y cualquier exposición previa.
- **Borrador:** una corrida del modelo por caso con el mismo esquema y entradas.
- **Revisión:** un segundo pase con el borrador, el esquema y las fuentes originales. El acumulado incluye ambos pases. Las correcciones del escenario de demo se aplican solo tras aprobación.

Para las condiciones de IA, los tiempos corresponden a la ejecución de CLI, incluidos inicio y respuesta, hasta obtener candidato estructurado. En la condición manual incluyen la preparación capturada por el operador. Un texto que falla el control se cuenta como candidato con incidencias. El tiempo hasta aprobación humana final se informa aparte si se mide. Para reducir arrastre, ejecutar la tanda manual antes de consultar el replay o usar un operador que no lo haya visto.

Medidas: tiempo por caso, campos críticos omitidos o sin respaldo, pendientes de producto omitidos y afirmaciones sin respaldo. El control automático comprueba campos, IDs y palabras mínimas. Para detectar paráfrasis engañosas, corroborar cada afirmación comercial del WhatsApp con su catálogo y revisar también afirmaciones ausentes en el arreglo de claims. Registrar la revisión por caso. No presentar tiempos ni mejoras como efecto causal, ni como resultados comerciales de la empresa.
