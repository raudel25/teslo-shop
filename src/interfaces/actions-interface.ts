export interface PaginatedRequest {
  take?: number;
  page?: number;
}

export interface PaginatedResponse<T> {
  current: number;
  // Number of pages.
  total: number;
  // Number of items in every page, when known.
  count?: number;
  data: T[];
}

export interface ApiResponse<T> {
  ok: boolean;
  value?: T;
  message?: string;
}
