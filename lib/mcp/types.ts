export interface UnderstandImageRequest {
  imageBase64: string;
  prompt: string;
}

export interface UnderstandImageResponse {
  result: string;
  error?: string;
}
