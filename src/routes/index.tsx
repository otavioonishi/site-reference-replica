import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import cover from "@/assets/gorila-capa.asset.json";
import mark from "@/assets/gorila-marca.asset.json";

export const Route = createFileRoute("/")({
  component: Home,
  head: () => ({
    meta: [
      { title: "Bloco do Gorila — Carnaval de Pinhal 2027" },
      {
        name: "description",
        content:
          "Viva o Carnaval de Pinhal: 06, 07, 08 e 09 de fevereiro de 2027 no Estádio José Costa. Garanta seu ingresso para o Bloco do Gorila.",
      },
      { property: "og:title", content: "Bloco do Gorila — Carnaval 2027" },
      {
        property: "og:description",
        content: "Viva o Carnaval de Pinhal. De 06 a 09 de fevereiro de 2027.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const menuItems = [
  "Line-up 2027",
  "Atrações",
  "Onde comprar",
  "Excursões",
  "Transparência",
  "Setores",
  "O Bloco",
  "Solidária",
  "Patrocínio",
  "Contato",
];
const lineup = [
  {
    day: "SÁBADO · 06/02",
    label: "PRIMEIRO DIA",
    artists: ["MC Hariel", "Mariana Fagundes", "Di Prima", "DJ Conrado"],
  },
  {
    day: "DOMINGO · 07/02",
    label: "SEGUNDO DIA",
    artists: ["Kamisa 10", "DJ Topo", "Quebrac", "Netto e Léo"],
  },
  {
    day: "SEGUNDA · 08/02",
    label: "TERCEIRO DIA",
    artists: ["Luan Pereira", "MC Pedrinho", "Pagode dos Ex", "DJ Ozzy"],
  },
  {
    day: "TERÇA · 09/02",
    label: "QUARTO DIA",
    artists: ["MC Lele JP", "Pop Mind", "Garage Machine"],
  },
];

function LineupCards() {
  return (
    <div className="carnival-lineup-grid">
      {lineup.map((day) => (
        <article className="carnival-day-card" key={day.day}>
          <h3>{day.day}</h3>
          <span>{day.label}</span>
          <ul>
            {day.artists.map((artist) => (
              <li key={artist}>{artist}</li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}

function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setReady(true);
  }, []);
  useEffect(() => {
    if (info) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [info]);
  return (
    <div className="carnival-page">
      <header className="carnival-header">
        <div className="carnival-header-inner">
          <Link className="carnival-brand" to="/" aria-label="Bloco do Gorila, início">
            <img src={mark.url} alt="" width="34" height="34" />
            <span>
              BLOCO DO <b>GORILA</b>
            </span>
          </Link>
          <button
            className="carnival-menu-toggle"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            disabled={!ready}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
          <nav
            className={menuOpen ? "carnival-nav is-open" : "carnival-nav"}
            aria-label="Navegação do Bloco"
          >
            {menuItems.map((item) =>
              item === "Atrações" || item === "Line-up 2027" ? (
                <a key={item} href="#atracoes" onClick={() => setMenuOpen(false)}>
                  {item}
                </a>
              ) : item === "Onde comprar" ? (
                <Link key={item} to="/ingressos">
                  {item}
                </Link>
              ) : (
                <button
                  key={item}
                  onClick={() => {
                    setInfo(item);
                    setMenuOpen(false);
                  }}
                >
                  {item}
                </button>
              ),
            )}
            <Link to="/ingressos" className="carnival-nav-ticket">
              INGRESSOS
            </Link>
          </nav>
        </div>
      </header>
      <main>
        <section className="carnival-hero" aria-labelledby="carnival-title">
          <svg
            className="carnival-waves"
            viewBox="0 0 1290 540"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 0H1290V540H0Z" className="wave-base" />
            <path
              d="M0 0H255 Q370 95 480 35 T705 10 T940 20 T1110 0 Q1200 75 1290 20V80 Q1180 85 1090 115 T890 65 T660 40 T440 85 T215 80 Q110 40 0 55Z"
              className="wave-pink"
            />
            <path
              d="M0 55 Q100 35 215 95 T440 105 T655 100 T895 85 T1110 110 Q1200 135 1290 80V138 Q1180 170 1100 172 T880 145 T650 172 T440 155 T210 166 Q90 125 0 137Z"
              className="wave-orange"
            />
            <path
              d="M0 217 Q100 238 205 275 T425 251 T655 238 T890 260 T1105 218 Q1210 180 1290 196V254 Q1205 241 1100 283 T875 308 T650 285 T425 310 T210 317 Q90 301 0 295Z"
              className="wave-pink"
            />
            <path
              d="M0 295 Q90 325 210 290 T440 284 T670 315 T890 300 T1100 280 Q1200 240 1290 258V318 Q1190 329 1100 310 T880 347 T660 328 T430 342 T210 350 Q105 395 0 378Z"
              className="wave-orange"
            />
            <path
              d="M0 460 Q115 382 210 427 T430 420 T660 446 T890 455 T1110 420 Q1220 439 1290 407V464 Q1180 478 1090 459 T880 474 T660 500 T440 502 T220 509 Q100 460 0 507Z"
              className="wave-pink"
            />
            <path
              d="M0 507 Q120 458 220 510 T440 514 T650 535 T875 490 Q960 483 1080 540H1290V540H0Z"
              className="wave-red"
            />
          </svg>
          <div className="carnival-hero-inner">
            <div className="carnival-copy">
              <span className="carnival-label">CARNAVAL 2027</span>
              <h1 id="carnival-title">
                VIVA O<br />
                CARNAVAL
                <br />
                DE <em>PINHAL</em>
              </h1>
              <div className="carnival-date">FEVEREIRO 2027 · 06, 07, 08 E 09</div>
              <p>
                Quatro dias de música, energia, encontros e muita história pra contar no Estádio
                José Costa. Viva o Carnaval do seu jeito, ao lado de quem faz a festa acontecer:
                você e a sua galera.
              </p>
              <div className="carnival-actions">
                <Link to="/ingressos" className="carnival-ticket">
                  GARANTA SEU INGRESSO
                </Link>
                <a href="#atracoes" className="carnival-artists-link">
                  VER ATRAÇÕES
                </a>
              </div>
            </div>
            <img
              className="carnival-cover"
              src={cover.url}
              alt="Bloco do Gorila — Viva o Carnaval de Pinhal"
              width="370"
              height="390"
              fetchPriority="high"
            />
          </div>
        </section>
        <section
          className="carnival-artists"
          id="atracoes"
          aria-labelledby="carnival-artists-title"
        >
          <div className="carnival-lineup-inner">
            <span className="carnival-label">LINE-UP 2027</span>
            <h2 id="carnival-artists-title">ATRAÇÕES</h2>
            <LineupCards />
            <div className="carnival-lineup-actions">
              <button className="carnival-ticket" onClick={() => setInfo("Line-up completa 2027")}>
                VER A LINE-UP COMPLETA
              </button>
              <p>
                Programação oficial divulgada no nosso Instagram{" "}
                <a
                  href="https://www.instagram.com/blocodogorila/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  @blocodogorila
                </a>
                .
              </p>
            </div>
          </div>
        </section>
      </main>
      <dialog
        className={
          info === "Line-up completa 2027" ? "info-dialog carnival-lineup-dialog" : "info-dialog"
        }
        aria-labelledby="home-info-title"
        ref={dialogRef}
        onCancel={() => setInfo(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setInfo(null);
        }}
      >
        <button className="close-dialog" aria-label="Fechar" onClick={() => setInfo(null)}>
          <X size={20} />
        </button>
        <h2 id="home-info-title">{info}</h2>
        {info === "Line-up completa 2027" ? (
          <LineupCards />
        ) : (
          <p>As informações desta seção ainda não foram disponibilizadas nesta prévia.</p>
        )}
        <button className="dialog-action" onClick={() => setInfo(null)}>
          Entendi
        </button>
      </dialog>
    </div>
  );
}
