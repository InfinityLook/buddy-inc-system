export interface DispatchMessageInput {
  fromDepartment: string;
  toTarget: 'vedeni';
  title: string;
  fileName?: string;
}

export interface DispatchMessage extends DispatchMessageInput {
  id: string;
  createdAt: string;
  senderName: string;
}
