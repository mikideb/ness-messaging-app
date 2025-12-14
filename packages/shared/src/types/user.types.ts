export interface User {
  id: string;
  username: string;
  createdAt: string;
}

export interface UserWithKeys extends User {
  publicKey: string;
}
