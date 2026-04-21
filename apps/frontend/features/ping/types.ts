export type PingData = {
  message: string;
  timestamp: string;
};

export type AiPingData = {
  reachable: boolean;
  httpStatus: number | null;
  aiStatus: string;
  aiService: string;
  detail: string;
  checkedAt: string;
};

export type PingApiResponse = {
  success: boolean;
  data: PingData | null;
  error?: {
    code: string;
    message: string;
  } | null;
};

export type AiPingApiResponse = {
  success: boolean;
  data: AiPingData | null;
  error?: {
    code: string;
    message: string;
  } | null;
};
