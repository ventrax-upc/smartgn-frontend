import { BaseResource } from '../../../shared/infrastructure/base-response';
import { InstallationStatus } from '../domain/model/installation.entity';

export interface InstallationResource extends BaseResource {
  id: string;
  accountId: string | null;
  propertyId: string;
  pointId: string;
  installerId: string | null;
  status: InstallationStatus;
  deviceId: string | null;
  createdAt: string;
  completedAt: string | null;
  version: number;
  address?: string | null;
  propertyName?: string | null;
  pointName?: string | null;
  installerName?: string;
  deviceSerialNumber?: string;
}

export type InstallationResponse = InstallationResource[];
