import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { Categoria, Producto, RolUsuario } from '../../../domain'
import type { ProductInput } from '../../../services'
import { Button, Notification, Select, Textarea, TextField } from '../../../shared/ui'
import { calculatePymePrices, validateProductInput, type ProductFormErrors, type PymeInput } from './product-validation'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface ProductFormProps {
  readonly apiMode?: boolean
  readonly categories: readonly Categoria[]
  readonly categoriesLoading?: boolean
  readonly initialProduct?: Producto
  readonly onAdjustInventory?: (delta: number) => Promise<void>
  readonly onCancel: () => void
  readonly onDeleteImage?: (imageId: string) => Promise<void>
  readonly onUploadImages?: (images: readonly File[]) => Promise<void>
  readonly onSubmit: (input: ProductInput, images?: readonly File[]) => Promise<void>
  readonly productFieldsDisabled?: boolean
  readonly role?: RolUsuario
  readonly submitLabel: string
  readonly wizard?: boolean
}

const WIZARD_STEPS = ['Información', 'Precios', 'Inventario', 'Imágenes'] as const

interface ProductImageCardProps {
  readonly alt: string
  readonly onDelete?: () => void
  readonly url: string
}

function ProductImageCard({ alt, onDelete, url }: ProductImageCardProps) {
  const [unavailable, setUnavailable] = useState(false)

  return <div className="vendor-product-image-card">
    <div className="vendor-product-image-card__preview">
      {unavailable
        ? <span>Sin vista previa</span>
        : <img alt={alt} onError={() => setUnavailable(true)} src={url} />}
    </div>
    {onDelete && <Button onClick={onDelete} size="sm" type="button" variant="danger">Retirar</Button>}
  </div>
}

export function ProductForm({ apiMode = false, categories, categoriesLoading = false, initialProduct, onAdjustInventory, onCancel, onDeleteImage, onUploadImages, onSubmit, productFieldsDisabled = false, role, submitLabel, wizard = false }: ProductFormProps) {
  const [nombre, setNombre] = useState(initialProduct?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(initialProduct?.descripcion ?? '')
  const [categoriaId, setCategoriaId] = useState(initialProduct?.categoriaId ?? '')
  const [precioRegular, setPrecioRegular] = useState(String(initialProduct?.precioRegular ?? ''))
  const [pymeInput, setPymeInput] = useState<PymeInput>({
    source: 'price', value: String(initialProduct?.precioPyme ?? ''),
  })
  const { price: precioPyme, discount, discountError } = calculatePymePrices(Number(precioRegular), pymeInput)
  const [existencias, setExistencias] = useState(String(initialProduct?.existencias ?? ''))
  const [imagenUrl, setImagenUrl] = useState(initialProduct?.imagenUrl ?? '')
  const [activo, setActivo] = useState(initialProduct?.activo ?? true)
  const [files, setFiles] = useState<readonly File[]>([])
  const [currentImages, setCurrentImages] = useState(initialProduct?.imagenes ?? [])
  const [inventoryDelta, setInventoryDelta] = useState('')
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [step, setStep] = useState(0)
  const imageInputRef = useRef<HTMLInputElement>(null)

  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files])
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews])

  const selectImages = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    if (currentImages.length + selected.length > 6) {
      event.target.value = ''
      setSubmitError('Un producto admite como máximo 6 imágenes en total.')
      return
    }
    const invalid = selected.find((file) => !ALLOWED_IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES)
    if (invalid) {
      event.target.value = ''
      setSubmitError(`“${invalid.name}” debe ser JPEG, PNG o WebP y pesar como máximo 5 MiB.`)
      return
    }
    setSubmitError(null)
    setFiles(selected)
  }

  const readDemoImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.addEventListener('load', () => { if (typeof reader.result === 'string') setImagenUrl(reader.result) })
    reader.readAsDataURL(file)
  }

  const handleDeleteImage = async (id: string) => {
    if (!onDeleteImage) return
    setSubmitError(null)
    try {
      await onDeleteImage(id)
      setCurrentImages((images) => images.filter((image) => image.id !== id))
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : 'No se pudo retirar la imagen.')
    }
  }

  const handleAdjustment = async () => {
    const delta = Number(inventoryDelta)
    if (!Number.isInteger(delta) || delta === 0) return setSubmitError('El ajuste debe ser un entero distinto de cero; representa un delta, no la existencia final.')
    if (role === 'vendedor' && delta < 0) return setSubmitError('Un vendedor solo puede aumentar existencias.')
    if (!onAdjustInventory) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await onAdjustInventory(delta)
      setInventoryDelta('')
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : 'No se pudo ajustar el inventario.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleImageUpload = async () => {
    if (!onUploadImages || files.length === 0) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await onUploadImages(files)
      setFiles([])
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : 'No se pudieron cargar las imágenes.')
    } finally {
      setSubmitting(false)
    }
  }

  const saveProduct = async () => {
    if (submitting || productFieldsDisabled || (wizard && step !== WIZARD_STEPS.length - 1)) return
    if (apiMode && !initialProduct && files.length === 0) {
      setSubmitError('Selecciona al menos una imagen antes de crear el producto.')
      return
    }
    const parseNumber = (value: string) => value.trim() === '' ? Number.NaN : Number(value)
    const input: ProductInput = { activo, categoriaId, descripcion, existencias: parseNumber(existencias), imagenUrl, nombre, precioPyme: parseNumber(precioPyme), precioRegular: parseNumber(precioRegular) }
    const nextErrors = validateProductInput(input, !apiMode)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      if (wizard) {
        if (nextErrors.nombre || nextErrors.categoriaId || nextErrors.descripcion) setStep(0)
        else if (nextErrors.precioRegular || nextErrors.precioPyme) setStep(1)
        else if (nextErrors.existencias) setStep(initialProduct ? 1 : 2)
        else if (nextErrors.imagenUrl) setStep(3)
      }
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      await onSubmit(input, files)
    } catch (reason) {
      setSubmitError(reason instanceof Error ? reason.message : 'No se pudo guardar el producto.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleNext = () => {
    const parseNumber = (value: string) => value.trim() === '' ? Number.NaN : Number(value)
    const input: ProductInput = { activo, categoriaId, descripcion, existencias: parseNumber(existencias), imagenUrl, nombre, precioPyme: parseNumber(precioPyme), precioRegular: parseNumber(precioRegular) }
    const allErrors = validateProductInput(input, !apiMode)
    const sectionErrors: ProductFormErrors = step === 0
      ? Object.fromEntries(Object.entries(allErrors).filter(([key]) => ['nombre', 'categoriaId', 'descripcion'].includes(key)))
      : step === 1
        ? productFieldsDisabled
          ? {}
          : Object.fromEntries(Object.entries(allErrors).filter(([key]) => ['precioRegular', 'precioPyme'].includes(key)))
        : step === 2 && !initialProduct
          ? Object.fromEntries(Object.entries(allErrors).filter(([key]) => key === 'existencias'))
        : {}
    setErrors(sectionErrors)
    if (Object.keys(sectionErrors).length > 0) return
    setStep((current) => current + 1)
  }

  const informationSection = <section className="vendor-panel"><h2>Información general</h2>
    <TextField error={errors.nombre} label="Nombre" onChange={(event) => setNombre(event.target.value)} required value={nombre} />
    <Select disabled={!categoriesLoading && categories.filter((category) => category.activo !== false).length === 0} error={errors.categoriaId} label="Categoría" loading={categoriesLoading} onChange={(event) => setCategoriaId(event.target.value)} required value={categoriaId}><option value="">{categoriesLoading ? 'Cargando categorías…' : categories.some((category) => category.activo !== false) ? 'Selecciona una categoría' : 'No hay categorías activas disponibles'}</option>{categories.filter((category) => category.activo !== false).map((category) => <option key={category.id} value={category.id}>{category.nombre}</option>)}</Select>
    <Textarea className="vendor-product-description" error={errors.descripcion} label="Descripción" onChange={(event) => setDescripcion(event.target.value)} required rows={2} value={descripcion} />
  </section>

  const pricesSection = <section className="vendor-panel"><h2>Estructura de precios</h2><div className="vendor-form-grid">
    <TextField disabled={productFieldsDisabled} error={errors.precioRegular} label="Precio regular (₡)" min="0.01" onChange={(event) => {
      setPrecioRegular(event.target.value)
      setErrors({ ...errors, precioRegular: undefined, precioPyme: undefined })
    }} required step="0.01" type="number" value={precioRegular} />
    <TextField disabled={productFieldsDisabled} error={discountError ? undefined : errors.precioPyme} label="Precio PYME (₡)" min="0.01" onChange={(event) => {
      setPymeInput({ source: 'price', value: event.target.value })
      setErrors({ ...errors, precioPyme: undefined })
    }} required step="0.01" type="number" value={precioPyme} />
    <TextField disabled={productFieldsDisabled} error={discountError} label="Descuento PYME (%)" min="0" max="100" onChange={(event) => {
      setPymeInput({ source: 'discount', value: event.target.value })
      setErrors({ ...errors, precioPyme: undefined })
    }} step="any" type="number" value={discount} />
  </div></section>

  const inventorySection = apiMode && initialProduct && onAdjustInventory
    ? <section className="vendor-panel"><h2>Ajuste de inventario</h2><p className="vendor-help">Ingresa un delta: positivo para aumentar y negativo para disminuir. No es la existencia final. Este ajuste se aplica al presionar el botón.</p><TextField label="Delta de existencias" onChange={(event) => setInventoryDelta(event.target.value)} step="1" type="number" value={inventoryDelta} /><Button disabled={submitting} onClick={() => void handleAdjustment()} type="button" variant="secondary">Aplicar ajuste</Button></section>
    : !initialProduct
      ? <section className="vendor-panel"><h2>Existencias iniciales</h2><p className="vendor-help">Indica cuántas unidades estarán disponibles al crear el producto.</p><TextField disabled={productFieldsDisabled} error={errors.existencias} label="Existencias iniciales" min="0" onChange={(event) => setExistencias(event.target.value)} required step="1" type="number" value={existencias} /></section>
    : !apiMode
      ? <section className="vendor-panel"><h2>Visibilidad y catálogo</h2><label className="vendor-checkbox"><input checked={activo} onChange={(event) => setActivo(event.target.checked)} type="checkbox" />Producto activo en catálogo</label></section>
      : <section className="vendor-panel"><h2>Inventario</h2><p className="vendor-help">Las existencias iniciales se configuraron en el paso de precios.</p></section>

  const imagesSection = <section className="vendor-panel"><div className="vendor-product-images__header"><h2>Imágenes del producto</h2>
    {productFieldsDisabled && onUploadImages && <Button className="vendor-image-upload-action" disabled={submitting || files.length === 0} onClick={() => void handleImageUpload()} size="sm" type="button" variant="secondary">Subir imágenes seleccionadas</Button>}
  </div>
    {apiMode ? <><p className="vendor-help">{initialProduct ? (productFieldsDisabled ? 'Selecciona las imágenes que quieras subir.' : 'Las imágenes nuevas se subirán al pulsar “Guardar cambios”.') : 'Selecciona al menos una imagen para habilitar la creación. Después de elegirla, confirma con “Crear producto”.'}</p><Button onClick={() => imageInputRef.current?.click()} type="button" variant="secondary">Seleccionar imágenes</Button><input accept="image/jpeg,image/png,image/webp" aria-label="Archivos de imagen del producto" className="sr-only" multiple onChange={selectImages} ref={imageInputRef} type="file" /><p className="vendor-help">Máximo 5 MiB por archivo y 6 imágenes en total. {files.length > 0 ? `${files.length} seleccionada(s): ${files.map((file) => file.name).join(', ')}` : 'Aún no has seleccionado archivos.'}</p></> : <><TextField error={errors.imagenUrl} label="URL o recurso local" onChange={(event) => setImagenUrl(event.target.value)} required value={imagenUrl} /><label className="vendor-image-picker">Seleccionar imagen local<input accept="image/*" onChange={readDemoImage} type="file" /></label></>}
    {(currentImages.length > 0 || previews.length > 0 || (!apiMode && imagenUrl)) && <div className="vendor-product-image-gallery">
      {currentImages.map((image) => <ProductImageCard alt="Imagen actual" key={image.id ?? image.url} onDelete={image.id && onDeleteImage ? () => void handleDeleteImage(image.id!) : undefined} url={image.url} />)}
      {previews.map(({ file, url }) => <ProductImageCard alt={`Previsualización de ${file.name}`} key={url} url={url} />)}
      {!apiMode && imagenUrl && <ProductImageCard alt="Previsualización del producto" url={imagenUrl} />}
    </div>}
  </section>

  if (wizard) return <form className="vendor-product-form vendor-product-form--wizard" noValidate onSubmit={(event) => event.preventDefault()}>
    <ol aria-label="Pasos del producto" className="vendor-product-steps">
      {WIZARD_STEPS.map((label, index) => <li aria-current={index === step ? 'step' : undefined} className={index === step ? 'is-current' : index < step ? 'is-complete' : undefined} key={label}><span>{index + 1}</span>{label}</li>)}
    </ol>
    {submitError && <Notification variant="danger" message={submitError} />}
    <div className={`vendor-product-form__step${step === 0 ? ' vendor-product-form__step--information' : step === 3 ? ' vendor-product-form__step--images' : ''}`}>
      {step === 0 && informationSection}
      {step === 1 && pricesSection}
      {step === 2 && inventorySection}
      {step === 3 && imagesSection}
    </div>
    <div className="vendor-form-actions vendor-form-actions--wizard">
      <div>
        {step > 0 && <Button disabled={submitting} onClick={() => setStep((current) => current - 1)} type="button" variant="secondary">Atrás</Button>}
        {step < WIZARD_STEPS.length - 1
          ? <Button key="next" disabled={submitting} onClick={handleNext} type="button">Siguiente</Button>
          : <Button key="save" disabled={productFieldsDisabled || (apiMode && !initialProduct && files.length === 0)} loading={submitting} onClick={() => void saveProduct()} type="button">{submitLabel}</Button>}
      </div>
    </div>
  </form>

  return <form className="vendor-product-form" noValidate onSubmit={(event) => { event.preventDefault(); void saveProduct() }}>
    {submitError && <Notification variant="danger" message={submitError} />}
    <div className="vendor-product-form__main">
      {informationSection}
      {imagesSection}
    </div>
    <div className="vendor-product-form__aside">
      {pricesSection}
      {inventorySection}
    </div>
    <div className="vendor-form-actions"><Button disabled={submitting} onClick={onCancel} variant="ghost">Cancelar</Button><Button disabled={productFieldsDisabled} loading={submitting} type="submit">{submitLabel}</Button></div>
  </form>
}
