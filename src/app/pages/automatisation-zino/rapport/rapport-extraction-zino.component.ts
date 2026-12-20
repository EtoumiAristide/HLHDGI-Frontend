import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { environment } from 'src/environments/environment';
import {
  RapportExtractionZinoService,
  RapportExtractionResponse,
  RapportFichierDto,
  RapportFactureDto
} from '../services/rapport-extraction-zino.service';

@Component({
  selector: 'app-rapport-extraction-zino',
  templateUrl: './rapport-extraction-zino.component.html',
  styleUrls: ['./rapport-extraction-zino.component.scss']
})
export class RapportExtractionZinoComponent implements OnInit {
  filtresForm: FormGroup;
  mailForm: FormGroup;

  loading = false;
  loadingExport = false;
  loadingMail = false;
  errorMessage = '';
  mailSuccessMessage = '';
  mailErrorMessage = '';

  rapport: RapportExtractionResponse | null = null;
  fichiers: RapportFichierDto[] = [];
  // Pagination (côté serveur) de la synthèse par fichier
  loadingFichiers = false;
  fichiersPageCourante = 0;
  fichiersTotalPages = 0;
  fichiersTotalItems = 0;
  fichiersTaillePage = environment.pageSize || 10;
  factures: RapportFactureDto[] = [];

  loadingFactures = false;

  // Formulaire de filtre et de tri du détail des factures (appliqué côté serveur)
  facturesFiltreForm: FormGroup;
  champsTriFactures = [
    { id: 'dateCreation', label: "Date d'envoi" },
    { id: 'dateFacture', label: 'Date de facture' },
    { id: 'codeEtablissement', label: 'Code établissement' },
    { id: 'numTicket', label: 'N° ticket' },
    { id: 'reference', label: 'Référence FNE' },
    { id: 'nomClient', label: 'Client' },
    { id: 'modePaiement', label: 'Mode de paiement' },
    { id: 'automatisationFileName', label: 'Fichier source' },
  ];
  currentPage = 0;
  totalPages = 0;
  totalItems = 0;
  pageSize = environment.pageSize || 10;

  afficherFormulaireMail = false;

  listeStatuts = [
    { id: null, label: 'Tous les statuts' },
    { id: 'PENDING', label: 'En attente' },
    { id: 'SENT', label: 'Envoyé avec succès' },
    { id: 'ERROR', label: 'En erreur' },
    { id: 'RELANCE', label: 'Relancé avec succès' },
    { id: 'ECHEC_DEFINITIF', label: 'Échec définitif' },
  ];

  constructor(
    private fb: FormBuilder,
    private rapportService: RapportExtractionZinoService,
  ) {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    this.facturesFiltreForm = this.fb.group({
      codeEtablissement: [''],
      numTicket: [null],
      referenceFNE: [''],
      nomClient: [''],
      typeFacture: [''],
      nomFichierSource: [''],
      sortBy: ['dateCreation'],
      sortDirection: ['DESC'],
    });

    this.filtresForm = this.fb.group({
      dateDebut: [this.toDateInputValue(firstDay), Validators.required],
      dateFin: [this.toDateInputValue(now), Validators.required],
      statut: [null],
    });

    this.mailForm = this.fb.group({
      destinataire: ['', [Validators.required, Validators.email]],
      format: ['excel', Validators.required],
    });
  }

  ngOnInit(): void {
    this.rechercher();
  }

  private toDateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private buildRequest() {
    return {
      dateDebut: this.filtresForm.value.dateDebut,
      dateFin: this.filtresForm.value.dateFin,
      statut: this.filtresForm.value.statut,
    };
  }

  rechercher(): void {
    if (this.filtresForm.invalid) {
      this.filtresForm.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.mailSuccessMessage = '';
    this.mailErrorMessage = '';

    this.rapportService.getRapport(this.buildRequest()).subscribe({
      next: (response) => {
        this.rapport = response.data;
        this.loading = false;
        this.rafraichirTicketsEnErreur();
      },
      error: (error) => {
        this.loading = false;
        this.errorMessage = 'Erreur lors du chargement du rapport. Vérifiez votre connexion ou les paramètres.';
        console.error('Erreur API rapport extraction Zino:', error);
        this.rapport = null;
      }
    });

    this.chargerFichiers(0);
    this.chargerFactures(0);
  }

  /** Requête du détail des factures : période du rapport + filtres du formulaire dédié. */
  /** Le nombre de tickets en erreur est calculé en arrière-plan : on le relit quelques secondes plus tard s'il manque. */
  private rafraichirTicketsEnErreur(tentative = 0): void {
    if (!this.rapport || this.rapport.totaux.nombreTicketsEnErreur != null || tentative >= 6) { return; }
    setTimeout(() => {
      this.rapportService.getRapport(this.buildRequest()).subscribe({
        next: (response) => {
          if (this.rapport && response.data?.totaux?.nombreTicketsEnErreur != null) {
            this.rapport.totaux.nombreTicketsEnErreur = response.data.totaux.nombreTicketsEnErreur;
          } else {
            this.rafraichirTicketsEnErreur(tentative + 1);
          }
        },
        error: () => { /* silencieux : la carte garde « … » */ }
      });
    }, 4000);
  }

  private buildRequestFactures() {
    const f = this.facturesFiltreForm.value;
    const texte = (v: any) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    return {
      ...this.buildRequest(),
      codeEtablissement: texte(f.codeEtablissement),
      numTicket: f.numTicket !== null && f.numTicket !== '' && !isNaN(Number(f.numTicket)) ? Number(f.numTicket) : null,
      referenceFNE: texte(f.referenceFNE),
      nomClient: texte(f.nomClient),
      typeFacture: texte(f.typeFacture),
      nomFichierSource: texte(f.nomFichierSource),
    };
  }

  filtrerFactures(): void {
    this.chargerFactures(0);
  }

  reinitialiserFiltresFactures(): void {
    this.facturesFiltreForm.reset({
      codeEtablissement: '', numTicket: null, referenceFNE: '', nomClient: '',
      typeFacture: '', nomFichierSource: '', sortBy: 'dateCreation', sortDirection: 'DESC',
    });
    this.chargerFactures(0);
  }

  private chargerFactures(page: number): void {
    if (this.filtresForm.invalid) { return; }

    this.loadingFactures = true;
    const f = this.facturesFiltreForm.value;

    this.rapportService.getFacturesPaginees(this.buildRequestFactures(), page, this.pageSize, f.sortBy || 'dateCreation', f.sortDirection || 'DESC').subscribe({
      next: (response) => {
        this.factures = response.data || [];
        this.currentPage = response.current_page || 0;
        this.totalPages = response.total_pages || 0;
        this.totalItems = response.total_items || 0;
        this.pageSize = response.page_size || this.pageSize;
        this.loadingFactures = false;
      },
      error: (error) => {
        this.loadingFactures = false;
        this.errorMessage = 'Erreur lors du chargement des factures.';
        console.error('Erreur API factures rapport extraction Zino:', error);
        this.factures = [];
        this.currentPage = 0;
        this.totalPages = 0;
        this.totalItems = 0;
      }
    });
  }

  private chargerFichiers(page: number): void {
    if (this.filtresForm.invalid) { return; }

    this.loadingFichiers = true;

    this.rapportService.getFichiersPagines(this.buildRequest(), page, this.fichiersTaillePage).subscribe({
      next: (response) => {
        this.fichiers = response.data || [];
        this.fichiersPageCourante = response.current_page || 0;
        this.fichiersTotalPages = response.total_pages || 0;
        this.fichiersTotalItems = response.total_items || 0;
        this.fichiersTaillePage = response.page_size || this.fichiersTaillePage;
        this.loadingFichiers = false;
      },
      error: (error) => {
        this.loadingFichiers = false;
        this.errorMessage = 'Erreur lors du chargement de la synthèse par fichier.';
        console.error('Erreur API fichiers rapport extraction Zino:', error);
        this.fichiers = [];
        this.fichiersPageCourante = 0;
        this.fichiersTotalPages = 0;
        this.fichiersTotalItems = 0;
      }
    });
  }

  changerPageFichiers(sens: 'prev' | 'next'): void {
    if (sens === 'prev' && this.fichiersPageCourante > 0) {
      this.chargerFichiers(this.fichiersPageCourante - 1);
    } else if (sens === 'next' && this.fichiersPageCourante + 1 < this.fichiersTotalPages) {
      this.chargerFichiers(this.fichiersPageCourante + 1);
    }
  }

  changePage(newPage: number | string): void {
    let page = this.currentPage;
    if (newPage === 'prev') {
      page = Math.max(0, this.currentPage - 1);
    } else if (newPage === 'next') {
      page = this.currentPage + 1 >= this.totalPages ? this.currentPage : this.currentPage + 1;
    } else if (typeof newPage === 'number') {
      page = newPage;
    }
    this.chargerFactures(page);
  }

  statutClass(statut: string): string {
    switch (statut) {
      case 'SENT': return 'badge bg-success';
      case 'ERROR': return 'badge bg-danger';
      case 'RELANCE': return 'badge bg-info text-dark';
      case 'ECHEC_DEFINITIF': return 'badge bg-dark';
      case 'PENDING': return 'badge bg-warning text-dark';
      default: return 'badge bg-secondary';
    }
  }

  private telechargerBlob(blob: Blob, filename: string): void {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    URL.revokeObjectURL(link.href);
    document.body.removeChild(link);
  }

  private suffixeFichier(): string {
    const v = this.filtresForm.value;
    return `${v.dateDebut}_${v.dateFin}`;
  }

  exportExcel(): void {
    if (this.filtresForm.invalid) { return; }
    this.loadingExport = true;
    this.rapportService.exportExcel(this.buildRequest()).subscribe({
      next: (blob) => {
        this.telechargerBlob(blob, `rapport_extraction_zino_${this.suffixeFichier()}.xlsx`);
        this.loadingExport = false;
      },
      error: (error) => {
        this.loadingExport = false;
        this.errorMessage = "Erreur lors de l'export Excel.";
        console.error('Erreur export excel rapport zino:', error);
      }
    });
  }

  exportTicketsEnErreur(): void {
    if (this.filtresForm.invalid) { return; }
    this.loadingExport = true;
    this.rapportService.exportTicketsEnErreur(this.buildRequest()).subscribe({
      next: (blob) => {
        this.telechargerBlob(blob, `tickets_en_erreur_zino_${this.suffixeFichier()}.xlsx`);
        this.loadingExport = false;
      },
      error: (error) => {
        this.loadingExport = false;
        this.errorMessage = "Erreur lors de l'export des tickets en erreur.";
        console.error('Erreur export tickets en erreur zino:', error);
      }
    });
  }

  exportPdf(): void {
    if (this.filtresForm.invalid) { return; }
    this.loadingExport = true;
    this.rapportService.exportPdf(this.buildRequest()).subscribe({
      next: (blob) => {
        this.telechargerBlob(blob, `rapport_extraction_zino_${this.suffixeFichier()}.pdf`);
        this.loadingExport = false;
      },
      error: (error) => {
        this.loadingExport = false;
        this.errorMessage = "Erreur lors de l'export PDF.";
        console.error('Erreur export pdf rapport zino:', error);
      }
    });
  }

  exportWord(): void {
    if (this.filtresForm.invalid) { return; }
    this.loadingExport = true;
    this.rapportService.exportWord(this.buildRequest()).subscribe({
      next: (blob) => {
        this.telechargerBlob(blob, `rapport_extraction_zino_${this.suffixeFichier()}.docx`);
        this.loadingExport = false;
      },
      error: (error) => {
        this.loadingExport = false;
        this.errorMessage = "Erreur lors de l'export Word.";
        console.error('Erreur export word rapport zino:', error);
      }
    });
  }

  toggleFormulaireMail(): void {
    this.afficherFormulaireMail = !this.afficherFormulaireMail;
    this.mailSuccessMessage = '';
    this.mailErrorMessage = '';
  }

  envoyerParMail(): void {
    if (this.mailForm.invalid || this.filtresForm.invalid) {
      this.mailForm.markAllAsTouched();
      return;
    }

    this.loadingMail = true;
    this.mailSuccessMessage = '';
    this.mailErrorMessage = '';

    const { destinataire, format } = this.mailForm.value;

    this.rapportService.envoyerParMail(this.buildRequest(), destinataire, format).subscribe({
      next: () => {
        this.loadingMail = false;
        this.mailSuccessMessage = `Rapport envoyé avec succès à ${destinataire}.`;
      },
      error: (error) => {
        this.loadingMail = false;
        this.mailErrorMessage = "Erreur lors de l'envoi du rapport par mail.";
        console.error('Erreur envoi mail rapport zino:', error);
      }
    });
  }
}
