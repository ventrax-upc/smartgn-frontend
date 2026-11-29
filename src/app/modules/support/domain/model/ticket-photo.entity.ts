import { BaseEntity } from '../../../../shared/domain/model/base-entity';

export class TicketPhoto implements BaseEntity {
  private readonly _id: string;
  private readonly _ticketId: string;
  private readonly _originalFilename: string | null;
  private readonly _uploadedByAccountId: string;
  private readonly _uploadedAt: string;

  constructor(props: {
    id: string;
    ticketId: string;
    originalFilename: string | null;
    uploadedByAccountId: string;
    uploadedAt: string;
  }) {
    this._id = props.id;
    this._ticketId = props.ticketId;
    this._originalFilename = props.originalFilename;
    this._uploadedByAccountId = props.uploadedByAccountId;
    this._uploadedAt = props.uploadedAt;
  }

  get id(): string {
    return this._id;
  }

  get ticketId(): string {
    return this._ticketId;
  }

  get originalFilename(): string | null {
    return this._originalFilename;
  }

  get uploadedByAccountId(): string {
    return this._uploadedByAccountId;
  }

  get uploadedAt(): string {
    return this._uploadedAt;
  }
}
