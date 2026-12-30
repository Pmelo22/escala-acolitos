import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });

  let fotoUrl: unknown;
  try {
    const body = await request.json();
    fotoUrl = body?.fotoUrl;
  } catch (e: any) {
    return NextResponse.json({ erro: "Body inválido: " + e.message }, { status: 400 });
  }

  if (typeof fotoUrl !== "string" || !fotoUrl.startsWith("data:image/")) {
    return NextResponse.json({ erro: "Imagem inválida" }, { status: 400 });
  }

  try {
    const sql = getClient();
    const [updated] = await sql`
      UPDATE usuarios
      SET foto_url = ${fotoUrl}
      WHERE id = ${session.user.id}
      RETURNING id
    `;

    if (!updated) {
      return NextResponse.json({ erro: "Usuário não encontrado" }, { status: 404 });
    }

    return NextResponse.json({ sucesso: true });
  } catch (error: any) {
    return NextResponse.json({ erro: "Erro ao salvar foto: " + error.message }, { status: 500 });
  }
}
