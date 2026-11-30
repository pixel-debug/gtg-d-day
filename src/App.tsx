import { useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Flame,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { RsvpForm } from './components/RsvpForm.tsx';

const mapsQuery = encodeURIComponent('-23.2674167,-45.8361111');
const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

export default function App() {
  const [showMap, setShowMap] = useState(false);
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="announcement">
        <span>FORA DO ESCRITÓRIO. PERTO DA CHURRASQUEIRA.</span>
        <span>
          Confraternização GTG 2026 <Sparkles size={13} />
        </span>
      </div>
      <header className="header">
        <a className="brand" href="#" aria-label="GTG na brasa, início">
          <Flame size={33} strokeWidth={1.7} />
          <span>
            GTG<span className="brand-small">na brasa.</span>
          </span>
        </a>
        <nav aria-label="Navegação principal">
          <a className="nav-active" href="#encontro">
            O encontro
          </a>
          <a href="#local">Como chegar</a>
          <a href="#presenca">
            Minha presença <ArrowUpRight size={14} />
          </a>
        </nav>
        <span className="header-note">
          <span className="live-dot" /> A resenha tá confirmada.
        </span>
      </header>
      <main className="page" id="conteudo">
        <section className="intro" aria-labelledby="title">
          <div>
            <div className="eyebrow">
              <span className="live-dot" /> A REUNIÃO MAIS BEM PASSADA DO ANO
            </div>
            <h1 id="title">
              Menos reunião.
              <br />
              Mais <span>churrascão.</span>
            </h1>
            <p>
              A confraternização da <strong>GTG vai ser na brasa.</strong>
              <br />
              Uma tarde pra sair da rotina, juntar o time e colocar a conversa em dia.
            </p>
            <a className="intro-link" href="#presenca">
              Bora fazer parte <ArrowDown size={16} />
            </a>
          </div>
          <div className="intro-stamp">
            <Flame size={29} />
            <strong>10 DEZ</strong>
            <span>QUINTA-FEIRA</span>
            <small>save the churras</small>
          </div>
        </section>
        <div className="content-layout">
          <div className="event-content">
            <section id="encontro" aria-labelledby="event-title">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">PODE BLOQUEAR A AGENDA</span>
                  <h2 id="event-title">
                    O ponto de encontro<span>.</span>
                  </h2>
                </div>
                <span className="small-tag">
                  <Flame size={13} /> Edição fim de ano
                </span>
              </div>
              <div className="barbecue-art">
                <img
                  src="/churrasco.svg"
                  alt="Ilustração de uma churrasqueira com espetinhos, pão de alho e a brasa acesa"
                  width="900"
                  height="440"
                />
                <span className="art-label">
                  <span className="live-dot" /> MODO CONFRATERNIZAÇÃO: ON
                </span>
                <div className="art-caption">
                  <span>O MELHOR STATUS DO DIA</span>
                  <strong>
                    Disponível
                    <br />
                    para um churrasco.
                  </strong>
                </div>
                <span className="art-sticker">
                  100%<small>fora da rotina</small>
                </span>
              </div>
              <div className="details-grid">
                <article className="detail-card">
                  <CalendarDays size={20} />
                  <span>QUANDO</span>
                  <h3>10 de dezembro</h3>
                  <p>Quinta-feira, 2026</p>
                </article>
                <article className="detail-card">
                  <Clock3 size={20} />
                  <span>QUE HORAS</span>
                  <h3>Das 13h às 17h</h3>
                  <p>A tarde é da GTG, não precisam voltar aos seus postos de trabalho.</p>
                </article>
                <article className="detail-card">
                  <MapPin size={20} />
                  <span>ONDE</span>
                  <h3>Clube de Campo Embraer</h3>
                  <a href="#local">
                    Ver como chegar <ArrowUpRight size={13} />
                  </a>
                </article>
              </div>
              <div className="meeting-note">
                <UtensilsCrossed size={20} />
                <p>
                  <strong>Pauta do dia:</strong> churrasco, boas conversas e nenhuma apresentação de
                  slides.
                  <br />
                  <span>O único follow-up permitido é repetir o pão de alho.</span>
                </p>
              </div>
            </section>
            <section className="location-section" id="local" aria-labelledby="location-title">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">TODOS OS CAMINHOS LEVAM À BRASA</span>
                  <h2 id="location-title">
                    Nos vemos no Clube de Campo<span>.</span>
                  </h2>
                  <span className="eyebrow">Reservamos o quiosque 18, próximo às quadras de tênis.</span>
                </div>
                <MapPin className="section-icon" size={24} />
              </div>
              <div className="map-layout">
                <div className="map-card">
                  {showMap ? (
                    <iframe
                      title="Localização do quiosque GTG no Google Maps"
                      src={`https://maps.google.com/maps?q=${mapsQuery}&output=embed`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      allowFullScreen
                    />
                  ) : (
                    <div className="map-placeholder">
                      <div className="map-pin">
                        <MapPin size={30} />
                      </div>
                      <strong>Clube de Campo Embraer</strong>
                      <p>O próximo destino do time.</p>
                      <button className="secondary-button" onClick={() => setShowMap(true)}>
                        Carregar mapa <ArrowUpRight size={15} />
                      </button>
                      <small>Ao carregar, você se conecta ao Google Maps.</small>
                    </div>
                  )}
                  <div className="map-footer">
                    <div>
                      <strong>Clube de Campo Embraer</strong>
                      <span>Localização do quiosque GTG.</span>
                    </div>
                    <a href={mapsUrl} target="_blank" rel="noreferrer">
                      Abrir no Maps <ArrowUpRight size={16} />
                    </a>
                  </div>
                </div>
                <figure className="kiosk-card">
                  <img
                    src="/quiosque-gtg.png"
                    alt="Vista aérea do Clube de Campo com o caminho até o quiosque GTG marcado"
                    width="768"
                    height="768"
                    loading="lazy"
                  />
                  <figcaption>Caminho até o quiosque GTG</figcaption>
                </figure>
              </div>
            </section>
            <div className="reminders">
              <div>
                <ShieldCheck size={21} />
                <p>
                  <strong>Sem perrengue na portaria.</strong> Não é sócio? Informe seu CPF ao
                  confirmar presença.
                </p>
              </div>
              <div>
                <MessageCircle size={21} />
                <p>
                  <strong>Traga seu melhor assunto.</strong> Só não vale começar com “aproveitando
                  que estamos todos aqui…”.
                </p>
              </div>
            </div>
          </div>
          <RsvpForm />
        </div>
        <div className="closing">
          <span>UM TIME. MUITAS HISTÓRIAS.</span>
          <p>
            A gente se encontra <strong>fora da rotina.</strong>
            <Sparkles size={19} />
          </p>
        </div>
      </main>
      <footer>
        <span className="footer-brand">
          <Flame size={19} /> GTG na brasa.
        </span>
        <span>Feito para juntar o time. E multiplicar as histórias.</span>
        <span>
          Até dia 10! <span aria-hidden="true">✳</span>
        </span>
      </footer>
    </>
  );
}
