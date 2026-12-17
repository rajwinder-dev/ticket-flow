import axios, { AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

import type {
  ApiResponse,
  FilterOptions,
  geneticApiResponse,
  PaginateResponse,
  PostRequest,
} from './axios.types.js';

export class ApiError extends Error {
  status?: number;
  code?: string;
  data?: unknown;

  constructor(
    message: string,
    status?: number,
    code?: string,
    data?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export type RequestContext = {
  getOrgId?: () => string | undefined;
  onUnauthorized?: () => void;
};

export class AxiosApi {
  apiUrl: string;
  api: AxiosInstance;
  private context: RequestContext = {};
  constructor({
    apiUrl = '/api/v1',
  }: {
    apiUrl?: string;
  } = {}) {
    this.context = {};
    this.apiUrl = apiUrl;

    this.api = axios.create({
      baseURL: this.apiUrl,
      withCredentials: true,
    });
    this.api.interceptors.request.use(
      async (config: InternalAxiosRequestConfig) => {
        const organizationId = this.context.getOrgId?.();
        if (organizationId)
          config.headers['x-organization-id'] = organizationId;
        return config;
      },
      (error) => {
        return Promise.reject(error);
      },
    );
  }
  setContext(context: RequestContext) {
    this.context = context;
    return this;
  }
  setApiUrl(url: string) {
    this.apiUrl = url;
    this.api.defaults.baseURL = url;
    return this;
  }
  private withQuery(path: string, filterOptions?: FilterOptions): string {
    if (!filterOptions) return path;
    const query = this.buildQuery(filterOptions);
    return query ? `${path}?${query}` : path;
  }
  async post<T = geneticApiResponse>({
    path,
    data,
    headers = 'application/json',
    options,
  }: PostRequest): Promise<ApiResponse<T>> {
    return await this.catchError(async () => {
      const response = await this.api.post<ApiResponse<T>>(`${path}`, data, {
        headers: {
          'Content-Type': headers,
        },
        ...(options || {}),
      });
      const res = response.data;
      if (res && res.status === 'fail')
        throw new ApiError(res.message || 'Request failed', response.status);
      return res;
    });
  }
  async get<T = geneticApiResponse>({
    path,
    filterOptions,
    headers = 'application/json',
  }: {
    path: string;
    filterOptions?: FilterOptions;
    headers?: string;
  }): Promise<ApiResponse<T>> {
    return await this.catchError(async () => {
      const url = this.withQuery(path, filterOptions);
      const response = await this.api.get<ApiResponse<T>>(url, {
        headers: {
          'Content-Type': headers,
        },
      });
      const res = response.data;
      if (res && res.status === 'fail')
        throw new ApiError(res.message || 'Request failed', response.status);

      return res;
    });
  }
  async getMany<T>({
    path,
    filterOptions,
    headers = 'application/json',
  }: {
    path: string;
    filterOptions?: FilterOptions;
    headers?: string;
  }): Promise<PaginateResponse<T>> {
    return await this.catchError(async () => {
      const url = this.withQuery(path, filterOptions);
      const response = await this.api.get<PaginateResponse<T>>(url, {
        headers: {
          'Content-Type': headers,
        },
      });
      const res = response.data;
      if (res && res.status === 'fail')
        throw new ApiError(res.message || 'Request failed', response.status);
      return res;
    });
  }
  async patch<T = geneticApiResponse>({
    path,
    data,
    headers = 'application/json',
  }: PostRequest): Promise<ApiResponse<T>> {
    return await this.catchError(async () => {
      const response = await this.api.patch<ApiResponse<T>>(`${path}`, data, {
        headers: {
          'Content-Type': headers,
        },
      });
      const res = response.data;
      if (res && res.status === 'fail')
        throw new ApiError(res.message || 'Request failed', response.status);
      return res;
    });
  }
  async delete<T = geneticApiResponse>({
    path,
    filterOptions,
    headers = 'application/json',
  }: {
    path: string;
    filterOptions?: FilterOptions;
    headers?: string;
  }): Promise<ApiResponse<T>> {
    return await this.catchError(async () => {
      const url = this.withQuery(path, filterOptions);
      const response = await this.api.delete<ApiResponse<T>>(url, {
        headers: {
          'Content-Type': headers,
        },
      });
      const res = response.data;
      if (res && res.status === 'fail')
        throw new ApiError(res.message || 'Request failed', response.status);
      return res;
    });
  }
  buildQuery(
    input: Record<string, unknown>,
  ) {
    const params: string[] = [];
    const appendParam = (k: string, v: unknown) => {
      if (v === undefined || v === null || v === '') return;
      params.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    };
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || value === null || value === '') continue;
      if (Array.isArray(value)) {
        const cleaned = value.filter(
          (item) => item !== undefined && item !== null && item !== '',
        );
        if (cleaned.length > 0) {
          params.push(
            `${encodeURIComponent(key)}=${cleaned.map((item) => encodeURIComponent(String(item))).join(',')}`,
          );
        }
      } else if (typeof value === 'object') {
        for (const [subKey, subValue] of Object.entries(
          value as Record<string, unknown>,
        )) {
          appendParam(subKey, subValue);
        }
      } else {
        appendParam(key, value);
      }
    }
    return params.join('&');
  }
  async catchError<T>(callback: () => Promise<T>): Promise<T> {
    try {
      return await callback();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) this.context.onUnauthorized?.();
        throw error;
      }
      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        const data = error.response?.data as
          | { message?: string; code?: string }
          | undefined;
        const apiMsg = data?.message || error.message || 'Request failed';
        if (status === 401) this.context.onUnauthorized?.();
        throw new ApiError(apiMsg, status, data?.code, error.response?.data);
      }
      if (error instanceof Error) {
        throw error;
      }
      throw new ApiError('Unknown error occurred');
    }
  }
}

// axios helper

export * from './axios.types.js';
