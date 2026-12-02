import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  CircleCheck,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  RotateCcw,
  Users,
} from 'lucide-react';
import { rsvpInputSchema, type DietaryPreference, type SavedRsvp } from '../../shared/rsvp.ts';
import { DuplicateRsvpError, getRsvp, saveRsvp } from '../services/rsvp-api.ts';

const dietaryOptions = [
  {
    value: 'omnivore',
    title: 'Time do espeto',
    description: 'Como carne. E participo da reunião do pão de alho.',
  },
  {
    value: 'vegetarian',
    title: 'Time da horta — vegetariana',
    description: 'Sem carnes ou peixes. Os legumes também merecem um lugar na brasa.',
  },
  {
    value: 'vegan',
    title: '100% vegetal — vegana',
    description: 'Sem ingredientes de origem animal. A resenha é animal. O prato, não.',
  },
] as const;

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  const number = digits.slice(2);
  const split = number.length > 8 ? 5 : 4;
  return `(${digits.slice(0, 2)}) ${number.slice(0, split)}${number.length > split ? `-${number.slice(split)}` : ''}`;
}

export function RsvpForm() {
  const [name, setName] = useState('');
  const [attending, setAttending] = useState<boolean | null>(null);
  const [adcMember, setAdcMember] = useState<boolean | null>(null);
  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference | null>(null);
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState<SavedRsvp | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const needsCpf = attending === true && adcMember === false;
  const hasStoredCpf = saved?.cpfStored === true;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    setError('');
    getRsvp(controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setSaved(value);
        if (value) {
          setName(value.name);
          setAttending(value.attending);
          setAdcMember(value.adcMember);
          setDietaryPreference(value.dietaryPreference);
          setPhone(value.phone ? formatPhone(value.phone) : '');
          setComplete(true);
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setError(cause instanceof Error ? cause.message : 'Erro ao carregar sua resposta.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (attending === null) {
      setError('Conta pra gente: você vai?');
      return;
    }
    if (needsCpf && !cpf.trim() && !hasStoredCpf) {
      setError('Informe seu CPF para a identificação na entrada do Clube de Campo.');
      return;
    }
    const parsed = rsvpInputSchema.safeParse({
      name,
      attending,
      adcMember: attending ? adcMember : null,
      dietaryPreference: attending ? dietaryPreference : null,
      ...(needsCpf && cpf.trim() ? { cpf } : {}),
      ...(needsCpf ? { phone } : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Confira os dados informados.');
      return;
    }
    setSaving(true);
    try {
      const value = await saveRsvp(parsed.data);
      setSaved(value);
      setName(value.name);
      setPhone(value.phone ? formatPhone(value.phone) : '');
      setCpf('');
      setComplete(true);
    } catch (cause: unknown) {
      if (cause instanceof DuplicateRsvpError) setDuplicate(true);
      else setError(cause instanceof Error ? cause.message : 'Erro ao salvar sua resposta.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <aside className="rsvp-panel" id="presenca" aria-labelledby="rsvp-title">
      <div className="panel-eyebrow">
        <span className="eyebrow">RESERVA ESSE MOMENTO</span>
        <Users size={19} />
      </div>
      <h2 id="rsvp-title">
        E aí, bora<span>?</span>
      </h2>
      <p className="panel-subtitle">Sua presença é o ingrediente principal.</p>
      <div className="mini-ticket">
        <div>
          <strong>10</strong>
          <span>DEZ</span>
        </div>
        <p>
          Churrasco da GTG<strong>13h às 17h · Clube de Campo Embraer</strong>
        </p>
        <FlameMark />
      </div>

      {loading ? (
        <p className="loading" role="status">
          <LoaderCircle className="spin" size={18} /> Conferindo sua reserva…
        </p>
      ) : complete && saved ? (
        <div className="confirmation" role="status">
          <span className="confirmation-icon">
            <CircleCheck size={32} />
          </span>
          <h3>{saved.attending ? 'Você tá na lista!' : 'Resposta anotada.'}</h3>
          <p>
            {saved.attending
              ? 'Pode preparar as histórias. A gente se encontra na brasa!'
              : 'Vai fazer falta na resenha. Se os planos mudarem, volte por aqui.'}
          </p>
          <button
            className="secondary-button"
            onClick={() => {
              setComplete(false);
              setError('');
            }}
          >
            <Pencil size={15} /> Alterar minha resposta
          </button>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={saving || loadFailed}>
            <label className="field-label" htmlFor="name">
              Seu nome completo <span>*</span>
            </label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              placeholder="Como você aparece na chamada?"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />

            <fieldset className="question attendance-question">
              <legend>
                Vai colar no churrasco? <span>*</span>
              </legend>
              <div className="choice-row">
                <label className={`choice ${attending === true ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="attending"
                    checked={attending === true}
                    onChange={() => {
                      setAttending(true);
                      setError('');
                    }}
                    required
                  />
                  <span>
                    <strong>Bora, eu vou!</strong>
                    <small>Já tô no clima.</small>
                  </span>
                  <Check size={15} />
                </label>
                <label className={`choice ${attending === false ? 'selected' : ''}`}>
                  <input
                    type="radio"
                    name="attending"
                    checked={attending === false}
                    onChange={() => {
                      setAttending(false);
                      setAdcMember(null);
                      setDietaryPreference(null);
                      setCpf('');
                      setPhone('');
                      setError('');
                    }}
                  />
                  <span>
                    <strong>Dessa vez, não</strong>
                    <small>Fico na saudade.</small>
                  </span>
                  <Check size={15} />
                </label>
              </div>
            </fieldset>

            {attending === true && (
              <fieldset className="question">
                <legend>
                  Você é sócio do ADC Clube de Campo? <span>*</span>
                </legend>
                <div className="choice-row membership">
                  <label className={`choice ${adcMember === true ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="member"
                      checked={adcMember === true}
                      onChange={() => {
                        setAdcMember(true);
                        setCpf('');
                        setPhone('');
                        setError('');
                      }}
                      required
                    />
                    <span>Sim, sou sócio</span>
                    <Check size={15} />
                  </label>
                  <label className={`choice ${adcMember === false ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="member"
                      checked={adcMember === false}
                      onChange={() => {
                        setAdcMember(false);
                        setError('');
                      }}
                    />
                    <span>Não sou sócio</span>
                    <Check size={15} />
                  </label>
                </div>
              </fieldset>
            )}

            {attending === true && (
              <fieldset className="question" aria-describedby="dietary-help">
                <legend>Qual é o seu time na grelha?</legend>
                <div className="choice-row dietary-choices">
                  {dietaryOptions.map((option) => (
                    <label
                      key={option.value}
                      className={`choice ${dietaryPreference === option.value ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="dietaryPreference"
                        value={option.value}
                        checked={dietaryPreference === option.value}
                        onChange={() => {
                          setDietaryPreference(option.value);
                          setError('');
                        }}
                      />
                      <span>
                        <strong>{option.title}</strong>
                        <small>{option.description}</small>
                      </span>
                      <Check size={15} />
                    </label>
                  ))}
                </div>
                <p className="field-help" id="dietary-help">
                  Opcional. É pra ajudar na organização, não pra abrir um debate no churrasco.
                </p>
                {dietaryPreference !== null && (
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setDietaryPreference(null)}
                  >
                    Prefiro não informar
                  </button>
                )}
              </fieldset>
            )}

            {needsCpf && (
              <div className="cpf-field">
                <label className="field-label" htmlFor="phone">
                  Seu telefone com DDD <span>*</span>
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel-national"
                  inputMode="tel"
                  placeholder="(00) 00000-0000"
                  maxLength={15}
                  required
                  value={phone}
                  onChange={(event) => setPhone(formatPhone(event.target.value))}
                />
              </div>
            )}
            {needsCpf && (
              <div className="cpf-field">
                <label className="field-label" htmlFor="cpf">
                  Seu CPF {!hasStoredCpf && <span>*</span>}
                </label>
                <input
                  id="cpf"
                  name="cpf"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={hasStoredCpf ? 'CPF já cadastrado' : '000.000.000-00'}
                  maxLength={14}
                  required={!hasStoredCpf}
                  value={cpf}
                  aria-describedby="cpf-help"
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '').slice(0, 11);
                    setCpf(
                      digits
                        .replace(/^(\d{3})(\d)/, '$1.$2')
                        .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
                        .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4'),
                    );
                  }}
                />
                <p className="field-help" id="cpf-help">
                  {hasStoredCpf
                    ? 'Por segurança, não exibimos o CPF salvo. Preencha somente para substituí-lo.'
                    : 'Será preciso te associar ao Clube de Campo. Mas fica tranquilo! Nada de consulta ao churrascômetro.'}
                </p>
              </div>
            )}
            <button className="submit-button" type="submit">
              {saving ? (
                <>
                  <span>Salvando resposta…</span>
                  <LoaderCircle className="spin" size={18} />
                </>
              ) : (
                <>
                  <span>{saved ? 'Salvar alteração' : 'Enviar minha resposta'}</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </fieldset>
          <p className="save-note">Mudou de ideia? Volte neste navegador e altere.</p>
        </form>
      )}
      {error && (
        <div className="error-message" role="alert">
          <p>{error}</p>
          {loadFailed && (
            <button onClick={() => setAttempt((value) => value + 1)}>
              <RotateCcw size={14} /> Tentar novamente
            </button>
          )}
        </div>
      )}
      {duplicate && (
        <DuplicateDialog hasSavedRsvp={saved !== null} onClose={() => setDuplicate(false)} />
      )}
      <div className="privacy-note">
        <LockKeyhole size={16} />
        <p>
          Seus dados não ficam públicos. CPF e telefone de não sócios são armazenados com
          criptografia para organizar a entrada no evento.
        </p>
      </div>
      <div className="panel-quote">
        “O único alinhamento de hoje
        <br />é o do espeto na churrasqueira.”
      </div>
    </aside>
  );
}

function DuplicateDialog({
  hasSavedRsvp,
  onClose,
}: {
  hasSavedRsvp: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      className="duplicate-dialog"
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="duplicate-title"
    >
      <h3 id="duplicate-title">Opa, essa brasa já acendeu!</h3>
      {showInstructions ? (
        <p>Para atualizar, volte ao navegador onde respondeu ou fale com a organização.</p>
      ) : (
        <p>Esse nome ou telefone já apareceu na lista. Quer atualizar sua resposta?</p>
      )}
      <div className="dialog-actions">
        {!showInstructions && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => (hasSavedRsvp ? onClose() : setShowInstructions(true))}
          >
            Quero atualizar
          </button>
        )}
        <button className="secondary-button" type="button" onClick={onClose}>
          {showInstructions ? 'Entendi' : 'Agora não'}
        </button>
      </div>
    </dialog>
  );
}

function FlameMark() {
  return (
    <span className="ticket-mark" aria-hidden="true">
      GTG
      <br />
      <strong>2026</strong>
    </span>
  );
}
