export interface Message {
  id: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    username: string;
  };
}

export interface EncryptedMessage {
  id: string;
  userId: string;
  encryptedContent: string;
  encryptionIv: string;
  encryptionAuthTag: string;
  createdAt: Date;
}
