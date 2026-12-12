import type { ApiPage, ApiPageQuery } from '../contracts/common'
import type {
  ApiCreateProduct,
  ApiCreateProductResponse,
  ApiInventoryAdjustment,
  ApiInventoryAdjustmentResponse,
  ApiManagedProduct,
  ApiProduct,
  ApiProductImage,
  ApiProductMutation,
} from '../contracts/catalog'
import { apiClient, type ApiClient, type ApiRequestOptions } from '../http-client'
import { toPageQueryString } from './query'

export function createCatalogApi(client: ApiClient = apiClient) {
  return {
    getProductById(
      productId: string,
      options?: ApiRequestOptions,
    ): Promise<ApiProduct | undefined> {
      return client.get<ApiProduct>(
        `productos/${encodeURIComponent(productId)}`,
        options,
      )
    },

    listProducts(
      query: ApiPageQuery = {},
      options?: ApiRequestOptions,
    ): Promise<ApiPage<ApiProduct> | undefined> {
      return client.get<ApiPage<ApiProduct>>(
        `productos${toPageQueryString(query)}`,
        options,
      )
    },

    listManagedProducts(query: ApiPageQuery = {}, options?: ApiRequestOptions) {
      return client.get<ApiPage<ApiManagedProduct>>(
        `productos${toPageQueryString({ ...query, gestion: true })}`,
        options,
      )
    },

    createProduct(input: ApiCreateProduct, options?: ApiRequestOptions) {
      return client.post<ApiCreateProductResponse, ApiCreateProduct>('productos', input, options)
    },

    updateProduct(productId: string, input: ApiProductMutation, options?: ApiRequestOptions) {
      return client.put<string, ApiProductMutation>(`productos/${encodeURIComponent(productId)}`, input, options)
    },

    deactivateProduct(productId: string, options?: ApiRequestOptions) {
      return client.delete<string>(`productos/${encodeURIComponent(productId)}`, options)
    },

    adjustInventory(productId: string, input: ApiInventoryAdjustment, options?: ApiRequestOptions) {
      if (!Number.isInteger(input.cantidad) || input.cantidad === 0) {
        return Promise.reject(new RangeError('El ajuste debe ser un entero distinto de cero.'))
      }
      return client.post<ApiInventoryAdjustmentResponse, ApiInventoryAdjustment>(
        `productos/${encodeURIComponent(productId)}/inventario/ajustes`, input, options,
      )
    },

    uploadImages(productId: string, images: readonly File[], options?: ApiRequestOptions) {
      const form = new FormData()
      images.forEach((image) => form.append('imagenes', image))
      return client.post<readonly ApiProductImage[], FormData>(
        `productos/${encodeURIComponent(productId)}/imagenes`, form, options,
      )
    },

    deleteImage(productId: string, imageId: string, options?: ApiRequestOptions) {
      return client.delete<string>(
        `productos/${encodeURIComponent(productId)}/imagenes/${encodeURIComponent(imageId)}`,
        options,
      )
    },
  }
}
