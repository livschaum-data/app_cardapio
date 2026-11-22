#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
Gera o icone do Planejador de Cardapio (PNG + ICO) sem dependencias externas
alem do Pillow.

Uso:
    python assets/icone/gerar-icone.py            # gera todos os tamanhos (variante A)
    python assets/icone/gerar-icone.py --variante b
    python assets/icone/gerar-icone.py --preview  # apenas previews 512px em assets/icone/preview
"""

import argparse
import math
import os
from pathlib import Path

from PIL import Image, ImageDraw

# ---------------------------------------------------------------- paleta
CREME = (246, 246, 243, 255)       # #F6F6F3
TERRACOTA = (201, 95, 74, 255)     # #C95F4A
TERRACOTA_ESCURO = (169, 72, 55, 255)  # #A94837
SALVIA = (113, 154, 131, 255)      # #719A83
SALVIA_ESCURO = (86, 131, 107, 255)  # #56836B
TINTA = (48, 52, 50, 255)          # #303432

BASE = Path(__file__).resolve().parent
SS = 4  # supersampling


def rgba(img, color):
    """Desenha em RGBA preservando o canal alfa."""
    return img


def novo(size, bg):
    img = Image.new("RGBA", (size, size), bg)
    return img


def arredondado(img, raio_ratio=0.225, full_bleed=False):
    """Aplica mascara de squircle (cantos arredondados) na imagem."""
    if full_bleed:
        return img
    size = img.size[0]
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    r = int(size * raio_ratio)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def leaf_polygon(base_xy, comprimento, largura, angulo_graus, passos=48):
    """Folha organica: duas curvas simetricas a partir da base."""
    bx, by = base_xy
    a = math.radians(angulo_graus)
    ca, sa = math.cos(a), math.sin(a)
    pts = []
    for sinal in (1, -1):
        seq = range(0, passos + 1) if sinal == 1 else range(passos, -1, -1)
        for i in seq:
            t = i / passos
            x = t * comprimento
            y = sinal * (largura / 2) * (math.sin(math.pi * t) ** 0.8)
            pts.append((bx + x * ca - y * sa, by + x * sa + y * ca))
    return pts


def raminho(draw, cx, cy, escala, cor_folha, cor_talo, inclinacao=-52):
    """Raminho com talo curvo e 5 folhas, centrado em (cx, cy)."""
    S = escala
    talo_w = max(2, int(S * 0.030))
    # talo: curva suave do canto inferior esquerdo ao superior direito
    pts = []
    for i in range(31):
        t = i / 30
        x = cx - 0.16 * S + t * 0.34 * S
        y = cy + 0.20 * S - t * 0.34 * S + math.sin(t * math.pi) * 0.035 * S
        pts.append((x, y))
    draw.line(pts, fill=cor_talo, width=talo_w, joint="curve")
    # folhas alternadas ao longo do talo
    posicoes = [(0.10, -1, 0.95), (0.32, 1, 1.0), (0.55, -1, 0.92), (0.78, 1, 0.8), (0.97, -1, 0.6)]
    for t, lado, esc in posicoes:
        idx = min(len(pts) - 1, int(t * (len(pts) - 1)))
        bx, by = pts[idx]
        ang = inclinacao + (1 if lado > 0 else -1) * 62
        comp = 0.115 * S * esc
        larg = 0.062 * S * esc
        draw.polygon(leaf_polygon((bx, by), comp, larg, ang), fill=cor_folha)
        # nervura
        draw.line([(bx, by), (bx + math.cos(math.radians(ang)) * comp * 0.8,
                              by + math.sin(math.radians(ang)) * comp * 0.8)],
                  fill=cor_talo, width=max(1, int(S * 0.008)))


# ---------------------------------------------------------------- variantes
def variante_a(size):
    """Creme: anel de prato terracota + raminho salvia no centro."""
    S = size
    img = novo(S, CREME)
    d = ImageDraw.Draw(img)
    cx = cy = S / 2
    r_ext = 0.320 * S
    r_int = 0.262 * S
    # anel do prato
    d.ellipse([cx - r_ext, cy - r_ext, cx + r_ext, cy + r_ext], fill=TERRACOTA)
    d.ellipse([cx - r_int, cy - r_int, cx + r_int, cy + r_int], fill=CREME)
    raminho(d, cx, cy, S * 0.76, SALVIA, SALVIA_ESCURO)
    return img


def variante_b(size):
    """Terracota: garfo e colher creme sobre disco de prato escuro."""
    S = size
    img = novo(S, TERRACOTA)
    d = ImageDraw.Draw(img)
    cx = cy = S / 2
    r = 0.315 * S
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=TERRACOTA_ESCURO)
    # garfo (esquerda)
    fx = cx - 0.105 * S
    topo, base = cy - 0.20 * S, cy + 0.22 * S
    haste = 0.045 * S
    largura_cabeca = 0.145 * S
    altura_cabeca = 0.075 * S
    # haste ligada a cabeca
    d.rounded_rectangle([fx - haste / 2, topo + altura_cabeca - haste, fx + haste / 2, base],
                        radius=haste / 2, fill=CREME)
    d.rounded_rectangle([fx - largura_cabeca / 2, topo, fx + largura_cabeca / 2, topo + altura_cabeca],
                        radius=0.018 * S, fill=CREME)
    # dentes
    for i in (-1, 0, 1):
        tx = fx + i * 0.046 * S
        d.rounded_rectangle([tx - 0.0115 * S, topo - 0.062 * S, tx + 0.0115 * S, topo + 0.035 * S],
                            radius=0.0115 * S, fill=CREME)
    # colher (direita)
    sx = cx + 0.108 * S
    d.rounded_rectangle([sx - haste / 2, topo + 0.12 * S, sx + haste / 2, base],
                        radius=haste / 2, fill=CREME)
    bw, bh = 0.125 * S, 0.185 * S
    d.ellipse([sx - bw / 2, topo, sx + bw / 2, topo + bh], fill=CREME)
    return img


def variante_c(size):
    """Salvia: folha de calendario creme com uma celula terracota."""
    S = size
    img = novo(S, SALVIA)
    d = ImageDraw.Draw(img)
    cx = S / 2
    cy = S / 2 + 0.015 * S
    pw, ph = 0.615 * S, 0.575 * S
    x0, y0 = cx - pw / 2, cy - ph / 2
    raio = 0.045 * S
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=raio, fill=CREME)
    # cabecalho
    cab_h = 0.11 * S
    mask = Image.new("L", (S, S), 0)
    dm = ImageDraw.Draw(mask)
    dm.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=raio, fill=255)
    dm.rectangle([0, y0 + cab_h, S, S], fill=0)
    d.bitmap((0, 0), mask, fill=SALVIA_ESCURO)
    # argolas (entram no cabecalho para nao parecerem soltas)
    for ox in (-0.10, 0.10):
        ax = cx + ox * S
        d.rounded_rectangle([ax - 0.017 * S, y0 - 0.055 * S, ax + 0.017 * S, y0 + 0.045 * S],
                            radius=0.017 * S, fill=CREME)
    # grade 3x3 com margens iguais acima e abaixo
    cel = 0.10 * S
    gap = 0.033 * S
    total = 3 * cel + 2 * gap
    gx0 = cx - total / 2
    gy0 = y0 + cab_h + (ph - cab_h - total) / 2
    terracota_idx = 4
    for i in range(3):
        for j in range(3):
            idx = i * 3 + j
            x = gx0 + j * (cel + gap)
            y = gy0 + i * (cel + gap)
            cor = TERRACOTA if idx == terracota_idx else SALVIA
            d.rounded_rectangle([x, y, x + cel, y + cel], radius=0.017 * S, fill=cor)
    return img


def variante_c_simples(size):
    """Versao reduzida do calendario para 16/32px: 1 dia marcado, sem grade fina."""
    S = size
    img = novo(S, SALVIA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2 + 0.015 * S
    pw, ph = 0.70 * S, 0.66 * S
    x0, y0 = cx - pw / 2, cy - ph / 2
    raio = 0.07 * S
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=raio, fill=CREME)
    cab_h = 0.19 * S
    mask = Image.new("L", (S, S), 0)
    dm = ImageDraw.Draw(mask)
    dm.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=raio, fill=255)
    dm.rectangle([0, y0 + cab_h, S, S], fill=0)
    d.bitmap((0, 0), mask, fill=SALVIA_ESCURO)
    # lateral marcada
    lado = 0.40 * S
    d.rounded_rectangle([cx - lado / 2, y0 + cab_h + (ph - cab_h - lado) / 2,
                         cx + lado / 2, y0 + cab_h + (ph - cab_h + lado) / 2],
                        radius=0.05 * S, fill=TERRACOTA)
    return img


# ------------------------------------------------------- talheres (modulo)
def garfo(d, cx, topo, h, cor):
    cab = 0.40 * h
    dente = 0.080 * h
    d.rounded_rectangle([cx - cab / 2, topo + 0.15 * h, cx + cab / 2, topo + 0.37 * h],
                        radius=0.040 * h, fill=cor)
    for i in (-1, 0, 1):
        tx = cx + i * 0.120 * h
        d.rounded_rectangle([tx - dente / 2, topo, tx + dente / 2, topo + 0.24 * h],
                            radius=dente / 2, fill=cor)
    d.rounded_rectangle([cx - 0.056 * h, topo + 0.33 * h, cx + 0.056 * h, topo + h],
                        radius=0.056 * h, fill=cor)


def faca(d, cx, topo, h, cor):
    d.rounded_rectangle([cx - 0.080 * h, topo, cx + 0.080 * h, topo + 0.60 * h],
                        radius=0.060 * h, fill=cor)
    d.rounded_rectangle([cx - 0.050 * h, topo + 0.56 * h, cx + 0.050 * h, topo + h],
                        radius=0.045 * h, fill=cor)


def colher(d, cx, topo, h, cor):
    bw, bh = 0.255 * h, 0.30 * h
    d.ellipse([cx - bw / 2, topo, cx + bw / 2, topo + bh], fill=cor)
    d.rounded_rectangle([cx - 0.050 * h, topo + 0.26 * h, cx + 0.050 * h, topo + h],
                        radius=0.050 * h, fill=cor)


def variante_d(size):
    """Prato com garfo e faca sobre fundo terracota."""
    S = size
    img = novo(S, TERRACOTA)
    d = ImageDraw.Draw(img)
    cx = cy = S / 2
    r = 0.195 * S
    esp = 0.032 * S
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=CREME)
    d.ellipse([cx - r + esp, cy - r + esp, cx + r - esp, cy + r - esp], fill=TERRACOTA)
    garfo(d, cx - 0.272 * S, 0.315 * S, 0.375 * S, CREME)
    faca(d, cx + 0.272 * S, 0.315 * S, 0.375 * S, CREME)
    return img


def variante_e(size):
    """Cartao de cardapio inclinado, com linhas de itens."""
    S = size
    img = novo(S, SALVIA)
    camada = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(camada)
    cx = cy = S / 2
    pw, ph = 0.44 * S, 0.55 * S
    x0, y0 = cx - pw / 2, cy - ph / 2
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=0.055 * S, fill=CREME)
    # faixa de titulo
    d.rounded_rectangle([x0 + 0.045 * S, y0 + 0.045 * S, x0 + pw - 0.045 * S, y0 + 0.125 * S],
                        radius=0.040 * S, fill=TERRACOTA)
    # linhas de itens
    d.rounded_rectangle([x0 + 0.075 * S, y0 + 0.070 * S, x0 + 0.225 * S, y0 + 0.100 * S],
                        radius=0.015 * S, fill=CREME)
    linhas = [(0.55, 0.185), (0.42, 0.245), (0.50, 0.305), (0.33, 0.365), (0.47, 0.425)]
    for largura, y in linhas:
        d.rounded_rectangle([x0 + 0.055 * S, y0 + y * S, x0 + (0.055 + largura * 0.62) * S,
                             y0 + (y + 0.030) * S], radius=0.015 * S, fill=SALVIA)
    camada = camada.rotate(-8, resample=Image.BICUBIC, center=(cx, cy))
    img.alpha_composite(camada)
    return img


def variante_g(size):
    """Livro de receitas fechado, com lombada e fitilho."""
    S = size
    img = novo(S, TERRACOTA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2
    pw, ph = 0.42 * S, 0.54 * S
    x0, y0 = cx - pw / 2, cy - ph / 2
    raio = 0.050 * S
    # capa
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=raio, fill=CREME)
    # lombada
    d.rounded_rectangle([x0, y0, x0 + 0.085 * S, y0 + ph], radius=raio, fill=TERRACOTA_ESCURO)
    d.rectangle([x0 + 0.050 * S, y0, x0 + 0.085 * S, y0 + ph], fill=TERRACOTA_ESCURO)
    # fitilho marcador saindo pela base
    d.rounded_rectangle([x0 + pw - 0.105 * S, y0 + ph - 0.02 * S, x0 + pw - 0.060 * S, y0 + ph + 0.055 * S],
                        radius=0.012 * S, fill=SALVIA)
    # linhas de texto na capa
    for i, largura in enumerate((0.155, 0.120)):
        y = y0 + 0.150 * S + i * 0.060 * S
        d.rounded_rectangle([x0 + 0.135 * S, y, x0 + (0.135 + largura) * S, y + 0.026 * S],
                            radius=0.013 * S, fill=SALVIA)
    return img
    return img


def variante_h(size):
    """Tigela terracota com vapor sobre fundo salvia."""
    S = size
    img = novo(S, SALVIA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2 + 0.045 * S
    # vapor
    for i in (-1, 0, 1):
        x_base = cx + i * 0.075 * S
        pts = []
        for k in range(25):
            t = k / 24
            pts.append((x_base + math.sin(t * math.pi * 2) * 0.016 * S, cy - 0.075 * S - t * 0.175 * S))
        d.line(pts, fill=CREME, width=int(0.020 * S), joint="curve")
    r = 0.255 * S
    # corpo da tigela (meia lua)
    d.pieslice([cx - r, cy - r, cx + r, cy + r], start=0, end=180, fill=TERRACOTA)
    # borda
    d.rounded_rectangle([cx - 0.285 * S, cy - 0.028 * S, cx + 0.285 * S, cy + 0.030 * S],
                        radius=0.029 * S, fill=TERRACOTA)
    return img


def variante_i(size):
    """Cloche de servir (tampa de prato)."""
    S = size
    img = novo(S, TERRACOTA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2
    base_y = cy + 0.185 * S
    d.rounded_rectangle([cx - 0.315 * S, base_y, cx + 0.315 * S, base_y + 0.055 * S],
                        radius=0.027 * S, fill=CREME)
    r = 0.245 * S
    d.pieslice([cx - r, base_y - r, cx + r, base_y + r], start=180, end=360, fill=CREME)
    d.ellipse([cx - 0.040 * S, base_y - r - 0.062 * S, cx + 0.040 * S, base_y - r + 0.018 * S],
              fill=CREME)
    return img


def variante_j(size):
    """Folha de cardapio: cada linha = um prato planejado."""
    S = size
    img = novo(S, SALVIA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2 + 0.01 * S
    pw, ph = 0.50 * S, 0.60 * S
    x0, y0 = cx - pw / 2, cy - ph / 2
    d.rounded_rectangle([x0, y0, x0 + pw, y0 + ph], radius=0.055 * S, fill=CREME)
    # titulo
    d.rounded_rectangle([x0 + 0.065 * S, y0 + 0.060 * S, x0 + 0.230 * S, y0 + 0.095 * S],
                        radius=0.018 * S, fill=TERRACOTA)
    # linhas do cardapio: bolinha (prato) + barra (refeicao)
    for i in range(3):
        y = y0 + (0.170 + i * 0.135) * S
        d.ellipse([x0 + 0.055 * S, y, x0 + 0.135 * S, y + 0.080 * S], fill=TERRACOTA)
        d.rounded_rectangle([x0 + 0.165 * S, y + 0.022 * S, x0 + (0.165 + 0.235) * S, y + 0.058 * S],
                            radius=0.018 * S, fill=SALVIA)
    return img


def variante_h_simples(size):
    """Tigela sem vapor, maior, para 16/32px."""
    S = size
    img = novo(S, SALVIA)
    d = ImageDraw.Draw(img)
    cx, cy = S / 2, S / 2 + 0.025 * S
    r = 0.315 * S
    d.pieslice([cx - r, cy - r, cx + r, cy + r], start=0, end=180, fill=TERRACOTA)
    d.rounded_rectangle([cx - 0.350 * S, cy - 0.038 * S, cx + 0.350 * S, cy + 0.042 * S],
                        radius=0.040 * S, fill=TERRACOTA)
    return img


VARIANTES = {
    "a": variante_a,
    "b": variante_b,
    "c": variante_c,
    "d": variante_d,
    "e": variante_e,
    "g": variante_g,
    "h": variante_h,
    "i": variante_i,
    "j": variante_j,
}
SIMPLES = {"c": variante_c_simples, "h": variante_h_simples}
OPCOES = {
    "d": "Prato + talheres",
    "e": "Cartão de cardápio",
    "g": "Livro de receitas",
    "h": "Tigela",
    "i": "Cloche",
    "j": "Lista de refeições",
}


def renderizar(variante, size, full_bleed=False, raio_ratio=0.225):
    big = size * SS
    if size <= 32 and variante in SIMPLES:
        img = SIMPLES[variante](big)
    else:
        img = VARIANTES[variante](big)
    img = arredondado(img, raio_ratio=raio_ratio, full_bleed=full_bleed)
    return img.resize((size, size), Image.LANCZOS)


def fonte(tamanho):
    from PIL import ImageFont
    for caminho in (r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\arial.ttf"):
        try:
            return ImageFont.truetype(caminho, tamanho)
        except OSError:
            continue
    return ImageFont.load_default()


def gerar_folha_opcoes():
    """Folha de contato com as opcoes de icone, em varios tamanhos."""
    from PIL import ImageDraw, ImageFont

    pasta = BASE / "preview"
    pasta.mkdir(exist_ok=True)
    nomes = list(OPCOES.items())
    cols = 3
    cel_w, cel_h = 384, 440
    linhas = (len(nomes) + cols - 1) // cols
    folha = Image.new("RGBA", (cols * cel_w, linhas * cel_h), (255, 255, 255, 255))
    d = ImageDraw.Draw(folha)
    f_num = fonte(17)
    f_nome = fonte(23)

    for idx, (v, nome) in enumerate(nomes):
        grande = renderizar(v, 512)
        grande.save(pasta / f"opcao-{v}.png")
        col, lin = idx % cols, idx // cols
        ox, oy = col * cel_w, lin * cel_h
        grande = grande.resize((208, 208), Image.LANCZOS)
        folha.alpha_composite(grande, (ox + (cel_w - 208) // 2, oy + 24))
        d.text((ox + cel_w / 2, oy + 250), f"{v.upper()} - {nome}", font=f_nome,
               fill=(48, 52, 50, 255), anchor="ma")
        # amostra em tamanhos reais
        x = ox + 48
        for t in (96, 64, 48, 32):
            im = renderizar(v, t)
            folha.alpha_composite(im, (x, oy + 290))
            d.text((x + t / 2, oy + 290 + t + 6), str(t), font=f_num,
                   fill=(115, 121, 117, 255), anchor="ma")
            x += t + 20
    folha.convert("RGB").save(pasta / "opcoes.png")
    print(f"Folha de opcoes em {pasta / 'opcoes.png'}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variante", default="h", choices=sorted(VARIANTES))
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--opcoes", action="store_true")
    args = ap.parse_args()

    if args.opcoes:
        gerar_folha_opcoes()
        return

    if args.preview:
        pasta = BASE / "preview"
        pasta.mkdir(exist_ok=True)
        for v in sorted(VARIANTES):
            renderizar(v, 512).save(pasta / f"proposta-{v}.png")
            renderizar(v, 48).save(pasta / f"proposta-{v}-48.png")
        print(f"Previews em {pasta}")
        return

    v = args.variante
    tamanhos = [512, 192, 180, 152, 120, 96, 48, 32, 16]
    for t in tamanhos:
        renderizar(v, t).save(BASE / f"icone-{t}.png")
    # versao full-bleed para Android/maskable (fundo sangrado, arte no safe zone)
    renderizar(v, 512, full_bleed=True).save(BASE / "icone-512-maskable.png")
    # favicon multi-resolucao
    icones = [renderizar(v, t) for t in (16, 32, 48, 64)]
    icones[-1].save(BASE / "favicon.ico", format="ICO",
                    sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print(f"Icones gerados (variante {v}) em {BASE}")


if __name__ == "__main__":
    main()
