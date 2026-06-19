import type { AxiosResponse } from 'axios'
import type { UnwrapRef } from 'vue'
import type { HttpResponse } from '@/api/interceptor'
import { ref } from 'vue'
import useLoading from './loading'

// use to fetch list
// Don't use async function. It doesn't work in async function.
// Use the bind function to add parameters
// example: useRequest(api.bind(null, {}))

export default function useRequest<T>(
  api: () => Promise<AxiosResponse<HttpResponse>>,
  defaultValue = [] as unknown as T,
  isLoading = true,
) {
  const { loading, setLoading } = useLoading(isLoading)
  const response = ref<T>(defaultValue)
  const error = ref<Error | null>(null)
  const errorMessage = ref<string>('')
  api()
    .then((res) => {
      response.value = res.data as unknown as UnwrapRef<T>
    })
    .catch((err) => {
      error.value = err
      if (err?.response?.data?.message) {
        errorMessage.value = err.response.data.message
      } else if (err?.message) {
        errorMessage.value = err.message
      }
    })
    .finally(() => {
      setLoading(false)
    })
  return { loading, response, error, errorMessage }
}
