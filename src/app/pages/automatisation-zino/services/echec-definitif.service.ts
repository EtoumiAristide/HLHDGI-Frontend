import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { url_path } from 'src/app/core-custom/constants/app.constant';
import { ApiRequestService } from 'src/app/core-custom/services/api-request.service';

export interface RegleEchecDefinitif {
  id?: number;
  libelle: string;
  motif: string;
  motifRegex: boolean;
  nbTentativesMax: number;
  delaiMinMinutes: number;
  actif: boolean;
}

export interface TicketBloque {
  id: number;
  codeEtablissement: string;
  numTicket: string;
  nbEchecs: number;
  derniereErreur: string;
  libelleRegle: string;
  dateBlocage: string;
}

@Injectable({
  providedIn: 'root'
})
export class EchecDefinitifService {

  constructor(private apiRequestService: ApiRequestService) { }

  getRegles(): Observable<any> {
    return this.apiRequestService.getAll(`${url_path.TICKETS_BLOQUES_EP}/regles`);
  }

  creerRegle(regle: RegleEchecDefinitif): Observable<any> {
    return this.apiRequestService.post({ endpoint: `${url_path.TICKETS_BLOQUES_EP}/regles`, data: JSON.stringify(regle) });
  }

  modifierRegle(id: number, regle: RegleEchecDefinitif): Observable<any> {
    return this.apiRequestService.put({ endpoint: `${url_path.TICKETS_BLOQUES_EP}/regles/${id}`, data: JSON.stringify(regle) });
  }

  getTicketsBloques(): Observable<any> {
    return this.apiRequestService.getAll(url_path.TICKETS_BLOQUES_EP);
  }

  debloquer(id: number): Observable<any> {
    return this.apiRequestService.post({ endpoint: `${url_path.TICKETS_BLOQUES_EP}/${id}/debloquer`, data: JSON.stringify({}) });
  }
}
