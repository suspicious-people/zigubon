export type ApiListResponse<T> = {
  items: T[];
  total: number;
};

export type ApiError = {
  code: string;
  message: string;
};

export type ApiResponse<T> = {
  success: boolean;
  data: T | null;
  error?: ApiError | null;
};
