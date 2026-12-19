import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, MapPin, Music2, Share, X, ChevronLeft, ChevronRight, Check } from "lucide-react";
import banner from "@/assets/bloco-do-gorila.asset.json";
import hariel from "@/assets/mc-hariel.asset.json";
import mariana from "@/assets/mariana-fagundes.asset.json";
import luan from "@/assets/luan-pereira.asset.json";
import lele from "@/assets/mc-lele-jp.asset.json";
import pagode from "@/assets/pagode-dos-ex.asset.json";
import { TicketPicker } from "@/components/ticket-picker";

export const Route = createFileRoute("/ingressos")({
  component: Index,
  head: () => ({ meta: [
    { title: "Bloco do Gorila - Yolo" },
    { name: "description", content: "Viva o Carnaval de Pinhal com o Bloco do Gorila. 06 de fevereiro de 2027, às 19:00, no Estádio José Costa." },
    { property: "og:title", content: "Bloco do Gorila - Yolo" },
    { property: "og:description", content: "Viva o Carnaval de Pinhal com o Bloco do Gorila." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
});

const artists = [
  { name: "MC Hariel", genre: "Funk", image: hariel.url },
  { name: "Mariana Fagundes", genre: "Sertanejo", image: mariana.url },
  { name: "Luan Pereira", genre: "Sertanejo", image: luan.url },
  { name: "MC Lele JP", genre: "Funk", image: lele.url },
  { name: "Pagode dos Ex", genre: "Pagode", image: pagode.url },
];

function Index() {
  const [dialog, setDialog] = useState<"tickets" | "contact" | "login" | "share" | null>(null);
  const [copied, setCopied] = useState(false);
  const [ready, setReady] = useState(false);
  const artistsRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { setReady(true); }, []);
  useEffect(() => {
    if (dialog) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [dialog]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch { setCopied(false); }
  }

  return (
    <>
      <header className="site-header page-container">
        <Link to="/" className="wordmark" aria-label="Yolo, início">
          <svg width="25" height="28" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M2 10 13 12 16 22 5 20Z M14 8 24 3 31 8 22 15Z M17 19 24 15 22 30 16 25Z" /></svg>
          <span>yolo</span>
        </Link>
        <nav aria-label="Navegação principal">
          <button className="contact-button" onClick={() => setDialog("contact")}>Contato</button>
          <button className="login-button" onClick={() => setDialog("login")}>Login</button>
        </nav>
      </header>
      <main className="page-container">
        <section className="event-layout" aria-label="Detalhes do evento">
          <img className="event-banner" src={banner.url} alt="Bloco do Gorila: Viva o Carnaval de Pinhal. De 06 a 09 de fevereiro. Garanta o seu ingresso." width="590" height="293" fetchPriority="high" />
          <div className="event-details">
            <div className="event-topline">
              <span className="category"><Music2 size={15} /> General</span>
              <button className="share-button" aria-label="Compartilhar evento" disabled={!ready} onClick={() => { setCopied(false); setDialog("share"); }}><Share size={17} /></button>
            </div>
            <h1>Bloco do Gorila</h1>
            <div className="detail-card"><CalendarDays size={20} /><div><p>06 de fevereiro de 2027</p><span>Sábado às 19:00</span></div></div>
            <div className="detail-card"><MapPin size={21} /><div><p>Estádio José Costa</p><span>Espírito Santo Do Pinhal - SP</span></div></div>
            <button className="buy-button" onClick={() => setDialog("tickets")}>Comprar ingressos</button>
          </div>
        </section>
        <section className="artists-section" aria-labelledby="artists-heading">
          <div className="artists-heading"><h2 id="artists-heading">Apresentando</h2><div className="artist-controls"><button aria-label="Artistas anteriores" onClick={() => artistsRef.current?.scrollBy({ left: -250, behavior: "smooth" })}><ChevronLeft size={18} /></button><button aria-label="Próximos artistas" onClick={() => artistsRef.current?.scrollBy({ left: 250, behavior: "smooth" })}><ChevronRight size={18} /></button></div></div>
          <div className="artist-list" ref={artistsRef}>
            {artists.map(artist => <article className="artist-card" key={artist.name}><img src={artist.image} alt={artist.name} width="40" height="40" loading="lazy" /><div><h3>{artist.name}</h3><p>{artist.genre}</p></div></article>)}
          </div>
        </section>
      </main>
      <dialog className={dialog === "tickets" ? "info-dialog ticket-dialog" : "info-dialog"} aria-labelledby={dialog === "tickets" ? "ticket-title" : "info-title"} ref={dialogRef} onCancel={() => setDialog(null)} onClick={event => { if (event.target === event.currentTarget) setDialog(null); }}>
        <button className="close-dialog" aria-label="Fechar" onClick={() => setDialog(null)}><X size={20} /></button>
        {dialog === "tickets" ? <TicketPicker /> : <>
        <span className="dialog-category">Bloco do Gorila</span>
        <h2 id="info-title">{dialog === "contact" ? "Contato" : dialog === "login" ? "Login" : "Compartilhar evento"}</h2>
        {dialog === "contact" && <p>O contato oficial da organização será disponibilizado em breve.</p>}
        {dialog === "login" && <p>Não é necessário entrar em uma conta aqui. A compra será feita diretamente na página de venda de ingressos.</p>}
        {dialog === "share" && <><p>Compartilhe o Bloco do Gorila com seus amigos!</p><button className="dialog-action" onClick={copyLink}>{copied ? <><Check size={17} /> Link copiado</> : <><Share size={17} /> Copiar link</>}</button></>}
        {dialog !== "share" && <button className="dialog-action" onClick={() => setDialog(null)}>Entendi</button>}
        </>}
      </dialog>
    </>
  );
}
