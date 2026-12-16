import { redirect } from "next/navigation";

// O middleware resolve host→slug antes de chegar aqui; a raiz só recebe
// tráfego de host da plataforma → volta pro app principal.
export default function Home() {
  redirect("https://seekerai.com.br");
}
