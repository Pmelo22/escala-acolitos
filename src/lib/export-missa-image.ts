const WINE = "#8B2635";
const GOLD = "#C9973A";
const CREAM = "#FCF8F1";
const SLATE = "#1E293B";
const MUTED = "#64748B";

const DIAS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export interface MissaExportAcolito {
  nome: string;
}

export interface MissaExportPayload {
  igrejaNome: string;
  dataHora: Date;
  tituloCelebracao?: string | null;
  celebrante?: string | null;
  tipo?: string | null;
  descricao?: string | null;
  vagasMinimas?: number;
  acolitos: MissaExportAcolito[];
}

type SharePayload = {
  title?: string;
  text?: string;
  files?: File[];
};

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "escala";
}

function formatDateForFilename(dataHora: Date) {
  const ano = dataHora.getFullYear();
  const mes = String(dataHora.getMonth() + 1).padStart(2, "0");
  const dia = String(dataHora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function formatClock(dataHora: Date) {
  return dataHora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fillStyle: string,
  strokeStyle?: string
) {
  const right = x + width;
  const bottom = y + height;

  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(right - radius, y);
  ctx.quadraticCurveTo(right, y, right, y + radius);
  ctx.lineTo(right, bottom - radius);
  ctx.quadraticCurveTo(right, bottom, right - radius, bottom);
  ctx.lineTo(x + radius, bottom);
  ctx.quadraticCurveTo(x, bottom, x, bottom - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();

  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.stroke();
  }
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [] as string[];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }

  lines.push(current);
  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  color: string,
  font: string,
  maxLines?: number
) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";

  const lines = wrapLines(ctx, text, maxWidth);
  const visibleLines = typeof maxLines === "number" ? lines.slice(0, maxLines) : lines;

  visibleLines.forEach((line, index) => {
    ctx.fillText(line, x, y + index * lineHeight);
  });

  return y + visibleLines.length * lineHeight;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  background: string,
  text: string,
  color: string,
  font: string
) {
  drawRoundedRect(ctx, x, y, width, height, height / 2, background);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(text, x + width / 2, y + height / 2 + 1);
  ctx.textAlign = "left";
}

function initials(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? "A";
  const segunda = partes[1]?.[0] ?? "";
  return `${primeira}${segunda}`.toUpperCase();
}

async function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Não foi possível gerar a imagem."));
        return;
      }
      resolve(blob);
    }, "image/png", 1);
  });
}

async function buildImageBlob(data: MissaExportPayload) {
  const confirmados = data.acolitos.filter((acolito) => acolito.nome.trim().length > 0);
  const width = 1080;
  const scale = 2;
  const tituloCelebracao = (data.tituloCelebracao?.trim() || "Celebração");

  const measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) {
    throw new Error("Não foi possível medir o conteúdo da imagem.");
  }

  measureCtx.textBaseline = "top";
  measureCtx.font = "700 42px Arial, sans-serif";
  const igrejaLines = wrapLines(measureCtx, data.igrejaNome, 620).slice(0, 3);
  const celebranteLines = data.celebrante
    ? wrapLines(measureCtx, data.celebrante, 620).slice(0, 2)
    : [];
  const descricaoLines = data.descricao
    ? wrapLines(measureCtx, data.descricao, 620).slice(0, 3)
    : [];
  const tipoLabel = data.tipo === "REGULAR" ? "Regular" : data.tipo === "ESPECIAL" ? "Especial" : null;

  const infoHeight =
    40 +
    igrejaLines.length * 48 +
    (celebranteLines.length > 0 ? 30 + celebranteLines.length * 34 + 10 : 0) +
    (tipoLabel ? 54 : 0) +
    (descricaoLines.length > 0 ? 30 + descricaoLines.length * 28 + 8 : 0);

  const sectionTop = 210 + infoHeight + 44;
  const height = Math.max(1320, sectionTop + 82 + confirmados.length * 92 + 120);

  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível criar o contexto da imagem.");
  }

  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  // Fundo
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(139, 38, 53, 0.08)";
  ctx.beginPath();
  ctx.arc(width - 140, 120, 170, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(201, 151, 58, 0.15)";
  ctx.beginPath();
  ctx.arc(120, height - 120, 160, 0, Math.PI * 2);
  ctx.fill();

  // Topo
  drawPill(ctx, 56, 48, 270, 42, WINE, "ESCALA CONFIRMADA", GOLD, "700 16px Arial, sans-serif");

  let titleFontSize = 60;
  ctx.font = `700 ${titleFontSize}px Georgia, 'Times New Roman', serif`;
  while (ctx.measureText(tituloCelebracao).width > 968 && titleFontSize > 34) {
    titleFontSize -= 2;
    ctx.font = `700 ${titleFontSize}px Georgia, 'Times New Roman', serif`;
  }
  ctx.fillStyle = SLATE;
  ctx.textBaseline = "top";
  ctx.fillText(tituloCelebracao, 56, 112);

  const dataHora = data.dataHora;
  const dia = dataHora.getDate();
  const mes = MESES[dataHora.getMonth()];
  const diaSemana = DIAS[dataHora.getDay()];
  const horario = formatClock(dataHora);

  // Bloco esquerdo com data
  drawRoundedRect(ctx, 56, 190, 260, 260, 32, WINE);
  ctx.fillStyle = GOLD;
  ctx.font = "700 22px Arial, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(String(dia), 86, 238);

  ctx.fillStyle = "#FFF7E6";
  ctx.font = "700 92px Arial, sans-serif";
  ctx.fillText(String(dia), 86, 268);

  ctx.font = "700 34px Arial, sans-serif";
  ctx.fillText(mes, 86, 372);

  ctx.font = "500 24px Arial, sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.fillText(`${diaSemana}, ${horario}`, 86, 418);

  // Informações principais
  ctx.fillStyle = GOLD;
  ctx.font = "700 18px Arial, sans-serif";
  ctx.fillText("IGREJA", 360, 210);

  ctx.font = "700 42px Arial, sans-serif";
  ctx.fillStyle = SLATE;
  const igrejaBottom = drawWrappedText(ctx, data.igrejaNome, 360, 240, 620, 48, SLATE, "700 42px Arial, sans-serif", 3);

  let infoY = igrejaBottom + 24;

  if (data.celebrante) {
    ctx.font = "700 18px Arial, sans-serif";
    ctx.fillStyle = GOLD;
    ctx.fillText("CELEBRANTE", 360, infoY);
    infoY += 30;

    ctx.font = "700 28px Arial, sans-serif";
    ctx.fillStyle = WINE;
    infoY = drawWrappedText(ctx, data.celebrante, 360, infoY, 620, 34, WINE, "700 28px Arial, sans-serif", 2) + 10;
  }

  if (tipoLabel) {
    drawPill(ctx, 360, infoY, 150, 36, "rgba(139, 38, 53, 0.08)", tipoLabel, WINE, "700 16px Arial, sans-serif");
    infoY += 54;
  }

  if (data.descricao) {
    ctx.font = "700 18px Arial, sans-serif";
    ctx.fillStyle = GOLD;
    ctx.fillText("OBSERVAÇÃO", 360, infoY);
    infoY += 30;
    ctx.font = "500 22px Arial, sans-serif";
    ctx.fillStyle = MUTED;
    infoY = drawWrappedText(ctx, data.descricao, 360, infoY, 620, 28, MUTED, "500 22px Arial, sans-serif", 3) + 8;
  }

  // Seção acólitos
  ctx.font = "700 30px Arial, sans-serif";
  ctx.fillStyle = SLATE;
  ctx.fillText(`Acólitos escalados (${confirmados.length}${typeof data.vagasMinimas === "number" ? `/${data.vagasMinimas}` : ""})`, 56, sectionTop);

  ctx.font = "500 18px Arial, sans-serif";
  ctx.fillStyle = MUTED;
  ctx.fillText("Lista pronta para compartilhar no WhatsApp", 56, sectionTop + 36);

  const listStartY = sectionTop + 82;

  confirmados.forEach((acolito, index) => {
    const rowY = listStartY + index * 92;
    drawRoundedRect(ctx, 56, rowY, 968, 74, 24, "#FFFFFF", "rgba(226, 232, 240, 0.9)");

    drawRoundedRect(ctx, 80, rowY + 14, 46, 46, 23, "rgba(139, 38, 53, 0.10)");
    ctx.fillStyle = WINE;
    ctx.font = "700 18px Arial, sans-serif";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(initials(acolito.nome), 103, rowY + 37);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";

    ctx.fillStyle = SLATE;
    ctx.font = "700 28px Arial, sans-serif";
    ctx.fillText(acolito.nome, 142, rowY + 18);

    drawPill(ctx, 840, rowY + 19, 150, 34, "rgba(201, 151, 58, 0.16)", "CONFIRMADO", GOLD, "700 15px Arial, sans-serif");
  });

  const footerY = height - 92;
  drawRoundedRect(ctx, 56, footerY, 968, 56, 18, "rgba(201, 151, 58, 0.15)");
  ctx.fillStyle = SLATE;
  ctx.font = "700 20px Arial, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("Gerado pelo Sistema Angele Dei", 80, footerY + 28);

  ctx.font = "500 17px Arial, sans-serif";
  ctx.fillStyle = MUTED;
  ctx.fillText("Compartilhe esta imagem diretamente no WhatsApp", 80, footerY + 42);

  return canvasToBlob(canvas);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportMissaImage(data: MissaExportPayload) {
  const tituloCelebracao = data.tituloCelebracao?.trim() || "Celebração";
  const blob = await buildImageBlob(data);
  const tituloSlug = slugify(tituloCelebracao);
  const filename = `${tituloSlug}-${slugify(data.igrejaNome)}-${formatDateForFilename(data.dataHora)}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  const nav = navigator as Navigator & {
    share?: (payload: SharePayload) => Promise<void>;
    canShare?: (payload: SharePayload) => boolean;
  };

  const sharePayload: SharePayload = {
    title: tituloCelebracao,
    text: `${tituloCelebracao} em ${data.igrejaNome}`,
    files: [file],
  };

  if (typeof nav.share === "function" && (!nav.canShare || nav.canShare(sharePayload))) {
    await nav.share(sharePayload);
    return;
  }

  downloadBlob(blob, filename);
}