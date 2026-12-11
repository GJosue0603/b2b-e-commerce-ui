import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import type { Categoria, Producto, RolUsuario } from '../../../domain'
import type { ProductInput } from '../../../services'
import { Button, Notification, Select, Textarea, TextField } from '../../../shared/ui'
import { validateProductInput, type ProductFormErrors } from './product-validation'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface ProductFormProps {
  readonly apiMode?: boolean
  readonly categories: readonly Categoria[]
  readonly initialProduct?: Producto
  readonly onAdjustInventory?: (delta: number) => Promise<void>
  readonly onCancel: () => void
  readonly onDeleteImage?: (imageId: string) => Promise<void>
  readonly onUploadImages?: (images: readonly File[]) => Promise<void>
  readonly onSubmit: (input: ProductInput, images?: readonly File[]) => Promise<void>
  readonly productFieldsDisabled?: boolean
  readonly role?: RolUsuario
  readonly submitLabel: string
}

export function ProductForm({ apiMode = false, categories, initialProduct, onAdjustInventory, onCancel, onDeleteImage, onUploadImages, onSubmit, productFieldsDisabled = false, role, submitLabel }: ProductFormProps) {
  const [nombre, setNombre] = useState(initialProduct?.nombre ?? '')
  const [descripcion, setDescripcion] = useState(initialProduct?.descripcion ?? '')
  const [categoriaId, setCategoriaId] = useState(initialProduct?.categoriaId ?? '')
  const [precioRegular, setPrecioRegular] = useState(String(initialProduct?.precioRegular ?? ''))
  const [precioPyme, setPrecioPyme] = useState(String(initialProduct?.precioPyme ?? ''))
  const [existencias, setExistencias] = useState(String(initialProduct?.existencias ?? ''))
  const [imagenUrl, setImagenUrl] = useState(initialProduct?.imagenUrl ?? '')
  const [activo, setActivo] = useState(initialProduct?.activo ?? true)
  const [files, setFiles] = useState<readonly File[]>([])
  const [currentImages, setCurrentImages] = useState(initialProduct?.imagenes ?? [])
  const [inventoryDelta, setInventoryDelta] = useState('')
  const [errors, setErrors] = useState<ProductFormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files])
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews])

  const selectImages = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    if (currentImages.length + selected.length > 6) return setSubmitError('Un producto admite como máximo 6 imágenes en total.')
    const invalid = selected.find((file) => !ALLOWED_IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES)
    if (invalid) return setSubmitError(`“${invalid.name}” debe ser JPEG, PNG o WebP y pesar como máximo 5 MiB.`)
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parseNumber = (value: string) => value.trim() === '' ? Number.NaN : Number(value)
    const input: ProductInput = { activo, categoriaId, descripcion, existencias: parseNumber(existencias), imagenUrl, nombre, precioPyme: parseNumber(precioPyme), precioRegular: parseNumber(precioRegular) }
    const nextErrors = validateProductInput(input, !apiMode)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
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

  return <form className="vendor-product-form" noValidate onSubmit={handleSubmit}>
    {submitError && <Notification variant="danger" message={submitError} />}
    <div className="vendor-product-form__main">
      <section className="vendor-panel"><h2>Información general</h2>
        <TextField error={errors.nombre} label="Nombre" onChange={(event) => setNombre(event.target.value)} required value={nombre} />
        <Select error={errors.categoriaId} label="Categoría" onChange={(event) => setCategoriaId(event.target.value)} required value={categoriaId}><option value="">Selecciona una categoría</option>{categories.filter((category) => category.activo || category.id === categoriaId).map((category) => <option key={category.id} value={category.id}>{category.nombre}</option>)}</Select>
        <Textarea error={errors.descripcion} label="Descripción" onChange={(event) => setDescripcion(event.target.value)} required value={descripcion} />
      </section>
      <section className="vendor-panel"><h2>Imágenes del producto</h2>
        {apiMode ? <><label className="vendor-image-picker">Seleccionar JPEG, PNG o WebP<input accept="image/jpeg,image/png,image/webp" multiple onChange={selectImages} type="file" /></label><p className="vendor-help">Máximo 5 MiB por archivo y 6 imágenes en total.</p></> : <><TextField error={errors.imagenUrl} label="URL o recurso local" onChange={(event) => setImagenUrl(event.target.value)} required value={imagenUrl} /><label className="vendor-image-picker">Seleccionar imagen local<input accept="image/*" onChange={readDemoImage} type="file" /></label></>}
        <div>{currentImages.map((image) => <div key={image.id ?? image.url}><img alt="Imagen actual" className="vendor-image-preview" src={image.url} />{image.id && onDeleteImage && <Button onClick={() => void handleDeleteImage(image.id!)} size="sm" variant="danger">Retirar</Button>}</div>)}{previews.map(({ file, url }) => <img alt={`Previsualización de ${file.name}`} className="vendor-image-preview" key={url} src={url} />)}{!apiMode && imagenUrl && <img alt="Previsualización del producto" className="vendor-image-preview" src={imagenUrl} />}</div>
        {productFieldsDisabled && onUploadImages && <Button disabled={submitting || files.length === 0} onClick={() => void handleImageUpload()} type="button" variant="secondary">Subir imágenes seleccionadas</Button>}
      </section>
    </div>
    <div className="vendor-product-form__aside">
      <section className="vendor-panel"><h2>Estructura de precios</h2><div className="vendor-form-grid">
        <TextField error={errors.precioRegular} label="Precio regular (₡)" min="0.01" onChange={(event) => setPrecioRegular(event.target.value)} required step="0.01" type="number" value={precioRegular} />
        <TextField error={errors.precioPyme} label="Precio PYME (₡)" min="0.01" onChange={(event) => setPrecioPyme(event.target.value)} required step="0.01" type="number" value={precioPyme} />
        {(!apiMode || !initialProduct) && <TextField error={errors.existencias} label="Existencias" min="0" onChange={(event) => setExistencias(event.target.value)} required step="1" type="number" value={existencias} />}
      </div></section>
      {apiMode && initialProduct && onAdjustInventory && <section className="vendor-panel"><h2>Ajuste de inventario</h2><p className="vendor-help">Ingresa un delta: positivo para aumentar y negativo para disminuir. No es la existencia final.</p><TextField label="Delta de existencias" onChange={(event) => setInventoryDelta(event.target.value)} step="1" type="number" value={inventoryDelta} /><Button disabled={submitting} onClick={() => void handleAdjustment()} type="button" variant="secondary">Aplicar ajuste</Button></section>}
      {!apiMode && <section className="vendor-panel"><h2>Visibilidad y catálogo</h2><label className="vendor-checkbox"><input checked={activo} onChange={(event) => setActivo(event.target.checked)} type="checkbox" />Producto activo en catálogo</label></section>}
    </div>
    <div className="vendor-form-actions"><Button disabled={submitting} onClick={onCancel} variant="ghost">Cancelar</Button><Button disabled={productFieldsDisabled} loading={submitting} type="submit">{submitLabel}</Button></div>
  </form>
}
