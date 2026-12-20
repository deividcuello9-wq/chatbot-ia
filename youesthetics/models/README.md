# Modelos 3D opcionales

La escena funciona sin ningún archivo aquí: si falta un modelo, se usa la versión hecha en código.

Para sustituir una pieza por un modelo real, copia el `.glb` o `.gltf` (con sus texturas) en esta carpeta y añádelo a `manifest.json`:

```json
{
  "camilla":    { "url": "models/camilla.glb" },
  "calentador": { "url": "models/calentador.glb", "rotateY": 1.57 },
  "planta":     { "url": "models/planta/potted_plant_02_1k.gltf" },
  "mesita":     { "url": "models/mesita/side_table_01_1k.gltf" },
  "jarron":     { "url": "models/jarron/ceramic_vase_03_1k.gltf" }
}
```

| Hueco        | Qué sustituye                         | Tamaño máximo (ancho × alto × fondo, m) |
|--------------|---------------------------------------|------------------------------------------|
| `camilla`    | la camilla                            | 3.5 × 0.95 × 1.05                        |
| `calentador` | la base y la olla (la cera se queda)  | 0.68 × 0.48 × 0.68                       |
| `planta`     | la planta del rincón                  | 1.3 × 2.0 × 1.3                          |
| `mesita`     | (nuevo) mesita junto a la camilla     | 0.62 × 0.62 × 0.62                       |
| `jarron`     | (nuevo) jarrón encima de la mesita    | 0.28 × 0.42 × 0.28                       |

Cada modelo se escala para caber en su hueco y se apoya en el suelo. Con `rotateY` (en radianes) lo giras, y con `size` puedes cambiar el tamaño del hueco.

Usa solo modelos con licencia que permita este uso, por ejemplo CC0 de [Poly Haven](https://polyhaven.com/models), y anota aquí de dónde sale cada uno.

## Créditos

Modelos de [Poly Haven](https://polyhaven.com), licencia [CC0](https://polyhaven.com/license), resolución 1k:

- `planta/`: [Potted Plant 02](https://polyhaven.com/a/potted_plant_02), de Rico Cilliers
- `mesita/`: [Side Table 01](https://polyhaven.com/a/side_table_01)
- `jarron/`: [Ceramic Vase 03](https://polyhaven.com/a/ceramic_vase_03)
