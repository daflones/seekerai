import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "ID inválido." }, { status: 400 });
  }
  const { data } = await session.supabase.from("lead_outputs")
    .select("tipo,conteudo").eq("id", id).eq("user_id", session.user.id).maybeSingle();
  if (!data || (data.tipo !== "generate_image" && data.tipo !== "generate_post")) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }

  const conteudo = data.conteudo as string;
  // Post é JSON com images[] — thumb é o primeiro slide.
  if (data.tipo === "generate_post") {
    try {
      const post = JSON.parse(conteudo) as { images?: string[] };
      const first = post.images?.[0];
      if (first && /^https?:\/\//i.test(first)) return NextResponse.redirect(first);
    } catch { /* formato inesperado */ }
    return NextResponse.json({ error: "Formato de imagem desconhecido." }, { status: 404 });
  }
  // Sem regex sobre o data URL inteiro: String.match/exec com captura
  // gigante em strings multi-MB transborda a pilha do motor de regex do
  // V8 (causa raiz do "Maximum call stack size exceeded" no Social).
  if (conteudo.slice(0, 11).toLowerCase() === "data:image/") {
    const sep = conteudo.indexOf(";base64,", 11);
    if (sep > 0) {
      const bytes = Buffer.from(conteudo.slice(sep + 8).replace(/\s/g, ""), "base64");
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "Content-Type": conteudo.slice(5, sep),
          "Cache-Control": "private, max-age=3600",
        },
      });
    }
  }
  if (/^https?:\/\//i.test(conteudo)) {
    return NextResponse.redirect(conteudo);
  }
  return NextResponse.json({ error: "Formato de imagem desconhecido." }, { status: 404 });
}
