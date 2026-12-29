import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { EchecDefinitifService, RegleEchecDefinitif, TicketBloque } from '../services/echec-definitif.service';

@Component({
  selector: 'app-echec-definitif-config',
  templateUrl: './echec-definitif-config.component.html'
})
export class EchecDefinitifConfigComponent implements OnInit {
  regles: RegleEchecDefinitif[] = [];
  bloques: TicketBloque[] = [];
  form: FormGroup;
  /** Identifiant de la règle en cours de modification (null = création). */
  editingId: number | null = null;
  loading = false;
  message = '';
  errorMessage = '';

  constructor(private fb: FormBuilder, private service: EchecDefinitifService) {
    this.form = this.fb.group({
      libelle: ['', Validators.required],
      motif: ['', Validators.required],
      motifRegex: [false],
      nbTentativesMax: [3, [Validators.required, Validators.min(1)]],
      delaiMinMinutes: [10, [Validators.required, Validators.min(0)]],
      actif: [true]
    });
  }

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.loading = true;
    this.service.getRegles().subscribe({
      next: (r) => { this.regles = Array.isArray(r?.data) ? r.data : []; this.loading = false; },
      error: (e) => this.erreur('Chargement des règles impossible.', e)
    });
    this.service.getTicketsBloques().subscribe({
      next: (r) => { this.bloques = Array.isArray(r?.data) ? r.data : []; },
      error: (e) => this.erreur('Chargement des tickets bloqués impossible.', e)
    });
  }

  enregistrer(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.reset();
    const regle: RegleEchecDefinitif = this.form.value;
    const appel = this.editingId !== null
      ? this.service.modifierRegle(this.editingId, regle)
      : this.service.creerRegle(regle);
    this.loading = true;
    appel.subscribe({
      next: () => {
        this.message = this.editingId !== null ? 'Règle modifiée.' : 'Règle créée.';
        this.annuler();
        this.charger();
      },
      error: (e) => this.erreur(e?.error?.message || 'Enregistrement impossible.', e)
    });
  }

  modifier(regle: RegleEchecDefinitif): void {
    this.editingId = regle.id ?? null;
    this.form.reset({
      libelle: regle.libelle, motif: regle.motif, motifRegex: !!regle.motifRegex,
      nbTentativesMax: regle.nbTentativesMax, delaiMinMinutes: regle.delaiMinMinutes, actif: !!regle.actif
    });
  }

  annuler(): void {
    this.editingId = null;
    this.form.reset({ libelle: '', motif: '', motifRegex: false, nbTentativesMax: 3, delaiMinMinutes: 10, actif: true });
  }

  basculerActif(regle: RegleEchecDefinitif): void {
    if (regle.id == null) { return; }
    this.reset();
    this.service.modifierRegle(regle.id, { ...regle, actif: !regle.actif }).subscribe({
      next: () => this.charger(),
      error: (e) => this.erreur('Modification impossible.', e)
    });
  }

  debloquer(ticket: TicketBloque): void {
    if (!window.confirm(`Débloquer le ticket ${ticket.numTicket} (établissement ${ticket.codeEtablissement}) ? Il pourra être renvoyé à la FNE.`)) {
      return;
    }
    this.reset();
    this.service.debloquer(ticket.id).subscribe({
      next: () => { this.message = `Ticket ${ticket.numTicket} débloqué.`; this.charger(); },
      error: (e) => this.erreur('Déblocage impossible.', e)
    });
  }

  private reset(): void {
    this.message = '';
    this.errorMessage = '';
  }

  private erreur(texte: string, e: any): void {
    this.loading = false;
    this.errorMessage = texte;
    console.error('Erreur écran échec définitif:', e);
  }
}
