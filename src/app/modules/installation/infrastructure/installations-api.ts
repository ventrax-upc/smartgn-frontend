import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Installation, InstallationStatus } from '../domain/model/installation.entity';
import { InstallationAssembler } from './installation-assembler';
import {
  InstallationResource,
} from './installation-response';

export interface InstallationTargetOption {
  propertyId: string;
  propertyName: string;
  propertyAddress: string;
  supplyPointId: string;
  locationName: string;
  serialNumber: string;
}

@Injectable({ providedIn: 'root' })
export class InstallationsApi {
  private readonly http = inject(HttpClient);
  private readonly assembler = inject(InstallationAssembler);
  private readonly url = `${environment.apiUrl}/installations`;

  getAll(status?: InstallationStatus): Observable<Installation[]> {
    const query = status ? `?status=${status}` : '';
    return this.http.get<InstallationResource[]>(`${this.url}${query}`).pipe(
      map((resources) => this.assembler.toEntitiesFromResponse(resources)),
      catchError((err) => throwError(() => this.toError(err, 'Could not load installations.'))),
    );
  }

  getTargetOptions(id: string): Observable<InstallationTargetOption[]> {
    return this.http.get<InstallationTargetOption[]>(`${this.url}/${id}/target`).pipe(
      catchError((err) => throwError(() => this.toError(err, 'Could not load supply points.'))),
    );
  }

  linkTarget(installation: Installation, option: InstallationTargetOption): Observable<Installation> {
    const { propertyId, supplyPointId } = option;
    return this.http.put<InstallationResource>(`${this.url}/${installation.id}/target`, {
      propertyId, supplyPointId, version: installation.version,
    }).pipe(
      map((resource) => this.assembler.toEntityFromResource(resource)),
      catchError((err) => throwError(() => this.toError(err, 'Could not link the supply point.'))),
    );
  }

  assign(id: string, installerId: string): Observable<Installation> {
    return this.http
      .post<InstallationResource>(`${this.url}/${id}/assign`, { installerId })
      .pipe(
        map((resource) => this.assembler.toEntityFromResource(resource)),
        catchError((err) => throwError(() => this.toError(err, 'Could not assign the installer.'))),
      );
  }

  changeStatus(id: string, status: InstallationStatus): Observable<Installation> {
    return this.http
      .patch<InstallationResource>(`${this.url}/${id}/status`, { status })
      .pipe(
        map((resource) => this.assembler.toEntityFromResource(resource)),
        catchError((err) => throwError(() => this.toError(err, 'Could not update the installation.'))),
      );
  }

  correctiveReview(installation: Installation, installerId: string, reason: string): Observable<Installation> {
    return this.http.post<InstallationResource>(`${this.url}/${installation.id}/corrective-review`, {
      installerId, reason, version: installation.version,
    }).pipe(
      map(resource => this.assembler.toEntityFromResource(resource)),
      catchError(err => throwError(() => this.toError(err, 'Could not coordinate the corrective review.'))),
    );
  }

  cancel(id: string, version: number, reason: string): Observable<Installation> {
    return this.http
      .post<InstallationResource>(`${this.url}/${id}/cancel`, { version, reason })
      .pipe(
        map((resource) => this.assembler.toEntityFromResource(resource)),
        catchError((err) => throwError(() => this.toError(err, 'Could not cancel the installation.'))),
      );
  }

  private toError(err: unknown, fallback: string): Error {
    const httpErr = err as
      | { error?: { details?: string; message?: string }; message?: string; status?: number }
      | undefined;
    const message = httpErr?.error?.details ?? httpErr?.error?.message ?? httpErr?.message ?? fallback;
    const error = new Error(message) as Error & { status?: number };
    error.status = httpErr?.status;
    return error;
  }
}
