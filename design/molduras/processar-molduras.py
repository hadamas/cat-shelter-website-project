"""
Prepara as molduras dos posts do Instagram para o gerador do site.

Entrada (originais exportadas do design, 1080 x 1350, sem transparência):
  design/images-source/molduras/capa.png    -> moldura da capa (sem textos)
  design/images-source/molduras/tema-1.png  -> moldura V1
  design/images-source/molduras/tema-2.png  -> moldura V2

Saída: web/public/images/molduras/
  capa.webp, tema-1.webp, tema-2.webp  (janela da foto transparente)
  capa-mini.jpg, tema-1-mini.jpg, tema-2-mini.jpg  (miniaturas do modal)

Uso (na raiz do projeto):  pip install opencv-python numpy
                           python design/molduras/processar-molduras.py

Se o desenho de uma moldura mudar de posição ou tamanho, ajuste as medidas
abaixo E as de web/app/components/adocao/admin/post/render.ts.
"""
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "design/images-source/molduras"
OUT = ROOT / "web/public/images/molduras"

# janela da foto: (x0, y0, x1, y1, raio) e um ponto no meio dela
MOLDURAS = {
    "capa": {"janela": (134, 237, 945, 937, 44), "centro": (540, 600),
             # divisores da barra de informações, apagados (o site desenha conforme os itens)
             "apagar": [(305, 1020, 318, 1127), (520, 1020, 533, 1127), (757, 1020, 770, 1144)]},
    "tema-1": {"janela": (78, 118, 1002, 1206, 22), "centro": (540, 600)},
    "tema-2": {"janela": (82, 128, 998, 1214, 22), "centro": (540, 600)},
}


def mascara_arredondada(shape, x0, y0, x1, y1, r):
    m = np.zeros(shape[:2], np.uint8)
    cv2.rectangle(m, (x0 + r, y0), (x1 - r, y1), 255, -1)
    cv2.rectangle(m, (x0, y0 + r), (x1, y1 - r), 255, -1)
    for cx, cy in [(x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)]:
        cv2.circle(m, (cx, cy), r, 255, -1)
    return m > 0


def processar(nome, cfg, tolerancia=30):
    bgr = cv2.imread(str(SRC / f"{nome}.png"))
    mini = cv2.resize(bgr, (216, 270), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(OUT / f"{nome}-mini.jpg"), mini, [cv2.IMWRITE_JPEG_QUALITY, 85])

    if cfg.get("apagar"):
        mk = np.zeros(bgr.shape[:2], np.uint8)
        for x0, y0, x1, y1 in cfg["apagar"]:
            mk[y0:y1, x0:x1] = 255
        bgr = cv2.inpaint(bgr, mk, 6, cv2.INPAINT_TELEA)

    rgb = bgr[:, :, ::-1].astype(np.float32)
    cx, cy = cfg["centro"]
    fundo = rgb[cy, cx].copy()
    dist = np.abs(rgb - fundo).sum(2)
    dentro = mascara_arredondada(bgr.shape, *cfg["janela"])
    # só a área da janela ligada ao centro fica transparente (desenhos por cima continuam)
    _, rotulos = cv2.connectedComponents(((dist < tolerancia) & dentro).astype(np.uint8), connectivity=4)
    buraco = rotulos == rotulos[cy, cx]
    # borda suave, sem "halo" da cor de fundo
    anel = (cv2.dilate(buraco.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~buraco & dentro
    alpha = np.ones(dist.shape, np.float32)
    alpha[buraco] = 0
    alpha[anel] = np.clip((dist[anel] - 10) / 90, 0, 1)
    sel = anel & (alpha > 0.02) & (alpha < 1)
    a = alpha[sel][:, None]
    rgb[sel] = np.clip((rgb[sel] - (1 - a) * fundo) / a, 0, 255)

    rgba = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
    cv2.imwrite(str(OUT / f"{nome}.webp"), cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
    print(f"{nome}: ok")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for nome, cfg in MOLDURAS.items():
        processar(nome, cfg)
