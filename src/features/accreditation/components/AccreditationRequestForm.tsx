import { useState, type FormEvent } from 'react'
import { Button, FileUpload, Textarea, TextField } from '../../../shared/ui'

export const MAX_PYME_PDF_BYTES = 10_000_000

export interface AccreditationRequestValues {
  readonly constancia: File
  readonly identificacionEmpresa: string
  readonly nombreEmpresa: string
  readonly observaciones: string
}

export interface AccreditationRequestFormProps {
  readonly apiMode?: boolean
  readonly externalSubmitFormId?: string
  readonly loading?: boolean
  readonly onSubmit: (values: AccreditationRequestValues) => Promise<void> | void
  readonly submitError?: string
}

type FieldErrors = Partial<Record<'constancia' | 'declaration' | 'identificacionEmpresa' | 'nombreEmpresa', string>>

export function AccreditationRequestForm({ apiMode = false, externalSubmitFormId, loading = false, onSubmit, submitError }: AccreditationRequestFormProps) {
  const [nombreEmpresa, setNombreEmpresa] = useState('')
  const [identificacionEmpresa, setIdentificacionEmpresa] = useState('')
  const [observaciones, setObservaciones] = useState('')
  const [files, setFiles] = useState<readonly File[]>([])
  const [declarationAccepted, setDeclarationAccepted] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const constancia = files[0]
    const nextErrors: FieldErrors = {}
    if (!nombreEmpresa.trim()) nextErrors.nombreEmpresa = 'Ingresa el nombre de la empresa.'
    if (!identificacionEmpresa.trim()) nextErrors.identificacionEmpresa = 'Ingresa la identificación de la empresa.'
    if (!constancia) {
      nextErrors.constancia = 'Adjunta la constancia PYME en formato PDF.'
    } else if (constancia.type !== 'application/pdf' && !constancia.name.toLocaleLowerCase().endsWith('.pdf')) {
      nextErrors.constancia = 'La constancia debe ser un archivo PDF.'
    } else if (constancia.size > MAX_PYME_PDF_BYTES) {
      nextErrors.constancia = 'La constancia no puede superar 10 000 000 bytes.'
    }
    if (!declarationAccepted) nextErrors.declaration = 'Debes aceptar la declaración para continuar.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length === 0 && constancia) {
      void onSubmit({ constancia, identificacionEmpresa: identificacionEmpresa.trim(), nombreEmpresa: nombreEmpresa.trim(), observaciones: observaciones.trim() })
    }
  }

  return (
    <form className="accreditation-request-form" id={externalSubmitFormId} noValidate onSubmit={handleSubmit}>
      <div className="accreditation-request-form__row">
        <TextField autoComplete="organization" disabled={loading} error={errors.nombreEmpresa} label="Nombre de la empresa" onChange={(event) => setNombreEmpresa(event.currentTarget.value)} required value={nombreEmpresa} />
        <TextField disabled={loading} error={errors.identificacionEmpresa} hint={externalSubmitFormId ? 'Cédula jurídica o identificación equivalente.' : 'Cédula jurídica, identificación tributaria o registro equivalente.'} label="Identificación de la empresa" onChange={(event) => setIdentificacionEmpresa(event.currentTarget.value)} required value={identificacionEmpresa} />
      </div>
      <Textarea disabled={loading} label="Observaciones (opcional)" onChange={(event) => setObservaciones(event.currentTarget.value)} rows={externalSubmitFormId ? 2 : undefined} value={observaciones} />
      <FileUpload
        accept="application/pdf,.pdf"
        compactFileActions={apiMode}
        disabled={loading}
        dropzoneButtonLabel={apiMode ? 'Haz clic o arrastra tu archivo aquí' : undefined}
        error={errors.constancia}
        files={files}
        hint={externalSubmitFormId ? 'Solo PDF, máximo 10 MB.' : 'Solo PDF. Tamaño máximo: 10 000 000 bytes.'}
        label="Constancia PYME"
        maxSizeBytes={MAX_PYME_PDF_BYTES}
        multiple={false}
        onChange={setFiles}
        required
      />
      <label className="accreditation-request-form__declaration">
        <input aria-describedby={errors.declaration ? 'accreditation-declaration-error' : undefined} aria-invalid={Boolean(errors.declaration) || undefined} checked={declarationAccepted} disabled={loading} onChange={(event) => setDeclarationAccepted(event.currentTarget.checked)} required type="checkbox" />
        <span>Declaro que la información es correcta y autorizo su revisión{apiMode ? ' administrativa.' : ' dentro de esta demostración.'}</span>
      </label>
      {errors.declaration && <small className="ui-field__error" id="accreditation-declaration-error">{errors.declaration}</small>}
      {submitError && <p className="accreditation-request-form__error" role="alert">{submitError}</p>}
      {!externalSubmitFormId && <Button loading={loading} size="lg" type="submit">Enviar solicitud de acreditación</Button>}
    </form>
  )
}
