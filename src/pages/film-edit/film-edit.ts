import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  apply,
  applyEach,
  form,
  FormField,
  max,
  min,
  minLength,
  pattern,
  required,
  schema,
  validateTree
} from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable } from 'rxjs';
import { Film } from '../../entities/film';
import { CanComponentDeactivate } from '../../guards/can-deactivate-guard';
import { DialogService } from '../../services/dialog-service';
import { FilmsService } from '../../services/films-service';
import { MessageService } from '../../services/message-service';

type PersonFormModel = {
  id: number;
  krstneMeno: string;
  stredneMeno: string;
  priezvisko: string;
};

type RankingFormModel = {
  name: string;
  value: string;
};

type PostavaFormModel = {
  postava: string;
  dolezitost: 'hlavn\u00E1 postava' | 'ved\u013Eaj\u0161ia postava';
  herec: PersonFormModel;
};

type FilmFormModel = {
  id?: number;
  nazov: string;
  slovenskyNazov: string;
  imdbID: string;
  rok: string;
  rankings: RankingFormModel[];
  reziser: PersonFormModel[];
  postava: PostavaFormModel[];
};

@Component({
  selector: 'app-film-edit',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    FormField,
    RouterLink
  ],
  templateUrl: './film-edit.html',
  styleUrl: './film-edit.scss',
  providers: [FilmsService]
})
export default class FilmEdit implements OnInit, CanComponentDeactivate {
  private readonly currentYear = new Date().getFullYear() + 1;

  filmsService = inject(FilmsService);
  messageService = inject(MessageService);
  router = inject(Router);
  activatedRoute = inject(ActivatedRoute);
  dialogService = inject(DialogService);

  loading = signal(false);
  saving = signal(false);
  submitAttempted = signal(false);
  saved = false;
  filmId = signal<number | undefined>(undefined);

  readonly roleOptions: Array<PostavaFormModel['dolezitost']> = [
    'hlavn\u00E1 postava',
    'ved\u013Eaj\u0161ia postava'
  ];

  model = signal<FilmFormModel>(this.createEmptyFilm());

  personSchema = schema<PersonFormModel>(person => {
    required(person.krstneMeno, { message: 'First name is required' });
    minLength(person.krstneMeno, 2, { message: 'First name must have at least 2 characters' });
    required(person.priezvisko, { message: 'Last name is required' });
    minLength(person.priezvisko, 2, { message: 'Last name must have at least 2 characters' });
  });

  rankingSchema = schema<RankingFormModel>(ranking => {
    required(ranking.name, { message: 'Ranking name is required' });
    minLength(ranking.name, 2, { message: 'Ranking name must have at least 2 characters' });
    required(ranking.value, { message: 'Ranking position is required' });
    min(ranking.value, 1, { message: 'Ranking position must be at least 1' });
    max(ranking.value, 500, { message: 'Ranking position must be at most 500' });
  });

  postavaSchema = schema<PostavaFormModel>(postava => {
    required(postava.postava, { message: 'Character name is required' });
    minLength(postava.postava, 2, { message: 'Character name must have at least 2 characters' });
    required(postava.dolezitost, { message: 'Character type is required' });
    pattern(postava.dolezitost, /^(hlavn\u00E1 postava|ved\u013Eaj\u0161ia postava)$/u, {
      message: 'Character type must be one of the allowed values'
    });
    apply(postava.herec, this.personSchema);
  });

  filmForm = form(this.model, film => {
    required(film.nazov, { message: 'Original title is required' });
    minLength(film.nazov, 2, { message: 'Original title must have at least 2 characters' });
    required(film.slovenskyNazov, { message: 'Slovak title is required' });
    minLength(film.slovenskyNazov, 2, { message: 'Slovak title must have at least 2 characters' });
    required(film.imdbID, { message: 'IMDb id is required' });
    pattern(film.imdbID, /^tt\d{7,8}$/i, { message: 'IMDb id must look like tt1234567' });
    required(film.rok, { message: 'Year is required' });
    min(film.rok, 1888, { message: 'Year must be 1888 or later' });
    max(film.rok, this.currentYear, { message: `Year must be ${this.currentYear} or earlier` });

    applyEach(film.reziser, this.personSchema);
    applyEach(film.postava, this.postavaSchema);
    applyEach(film.rankings, this.rankingSchema);

    minLength(film.reziser, 1, { message: 'Add at least one director' });
    minLength(film.postava, 1, { message: 'Add at least one character' });

    validateTree(film.reziser, ({ value }) => {
      const duplicate = this.findDuplicateBy(value(), director => this.personLabel(director));
      return duplicate
        ? { kind: 'duplicateDirector', message: `Director "${duplicate}" is duplicated` }
        : null;
    });

    validateTree(film.rankings, ({ value }) => {
      const duplicate = this.findDuplicateBy(value(), ranking => ranking.name);
      return duplicate
        ? { kind: 'duplicateRanking', message: `Ranking "${duplicate}" is duplicated` }
        : null;
    });
  });

  title = computed(() => this.filmId() === undefined ? 'Add New Film' : `Edit Film #${this.filmId()}`);

  ngOnInit(): void {
    const id = Number(this.activatedRoute.snapshot.paramMap.get('id'));
    if (Number.isNaN(id)) {
      return;
    }

    this.filmId.set(id);
    this.loading.set(true);
    this.filmsService.getFilm(id).pipe(
      finalize(() => this.loading.set(false))
    ).subscribe(film => {
      const formModel = this.mapFilmToForm(film);
      this.model.set(formModel);
      this.filmForm().reset(formModel);
      this.submitAttempted.set(false);
    });
  }

  addDirector() {
    this.model.update(model => ({
      ...model,
      reziser: [...model.reziser, this.createEmptyPerson()]
    }));
  }

  removeDirector(index: number) {
    this.model.update(model => ({
      ...model,
      reziser: model.reziser.filter((_, currentIndex) => currentIndex !== index)
    }));
  }

  addCharacter() {
    this.model.update(model => ({
      ...model,
      postava: [...model.postava, this.createEmptyPostava()]
    }));
  }

  removeCharacter(index: number) {
    this.model.update(model => ({
      ...model,
      postava: model.postava.filter((_, currentIndex) => currentIndex !== index)
    }));
  }

  addRanking() {
    this.model.update(model => ({
      ...model,
      rankings: [...model.rankings, this.createEmptyRanking()]
    }));
  }

  removeRanking(index: number) {
    this.model.update(model => ({
      ...model,
      rankings: model.rankings.filter((_, currentIndex) => currentIndex !== index)
    }));
  }

  onSubmit(event: Event) {
    event.preventDefault();
    this.submitAttempted.set(true);

    if (this.filmForm().invalid()) {
      return;
    }

    this.saving.set(true);
    void this.saveFilm(this.model()).finally(() => this.saving.set(false));
  }

  canDeactivate(): boolean | Observable<boolean> {
    if (this.saved || !this.filmForm().dirty()) {
      return true;
    }
    return this.dialogService.confirm(
      'Form not saved',
      'Do you really want to leave without saving this film?'
    );
  }

  shouldShowErrors(field: any) {
    return this.submitAttempted() || field().touched();
  }

  firstErrorMessage(field: any) {
    if (!this.shouldShowErrors(field) || !field().invalid()) {
      return '';
    }
    const error = field().errors()[0];
    return error?.message ?? error?.kind ?? '';
  }

  allErrorMessages(field: any) {
    if (!this.shouldShowErrors(field) || !field().invalid()) {
      return [];
    }
    return field().errors().map((error: { message?: string; kind: string }) => error.message ?? error.kind);
  }

  private async saveFilm(formValue: FilmFormModel) {
    return await new Promise(resolve => {
      this.filmsService.saveFilm(this.mapFormToFilm(formValue)).subscribe({
        next: savedFilm => {
          this.saved = true;
          this.messageService.successMessage(`Film "${savedFilm.nazov}" saved successfully`);
          this.router.navigateByUrl('/films');
          resolve(null);
        },
        complete: () => resolve(null)
      });
    });
  }

  private mapFilmToForm(film: Film): FilmFormModel {
    const rankingEntries = Object.entries(film.poradieVRebricku ?? {}).map(([name, value]) => ({
      name,
      value: value?.toString() ?? ''
    }));

    return {
      id: film.id,
      nazov: film.nazov ?? '',
      slovenskyNazov: film.slovenskyNazov ?? '',
      imdbID: film.imdbID ?? '',
      rok: film.rok?.toString() ?? '',
      rankings: rankingEntries,
      reziser: (film.reziser ?? []).map(person => ({
        id: Number(person.id ?? 0),
        krstneMeno: person.krstneMeno ?? '',
        stredneMeno: person.stredneMeno ?? '',
        priezvisko: person.priezvisko ?? ''
      })),
      postava: (film.postava ?? []).map(postava => ({
        postava: postava.postava ?? '',
        dolezitost: postava.dolezitost ?? 'hlavn\u00E1 postava',
        herec: {
          id: Number(postava.herec?.id ?? 0),
          krstneMeno: postava.herec?.krstneMeno ?? '',
          stredneMeno: postava.herec?.stredneMeno ?? '',
          priezvisko: postava.herec?.priezvisko ?? ''
        }
      }))
    };
  }

  private mapFormToFilm(formValue: FilmFormModel): Film {
    const rankingMap = formValue.rankings.reduce<Record<string, number>>((result, ranking) => {
      result[ranking.name.trim()] = Number(ranking.value);
      return result;
    }, {});

    return new Film(
      formValue.nazov.trim(),
      Number(formValue.rok),
      formValue.slovenskyNazov.trim(),
      formValue.imdbID.trim(),
      formValue.reziser.map(person => ({
        id: person.id ?? 0,
        krstneMeno: person.krstneMeno.trim(),
        stredneMeno: person.stredneMeno.trim(),
        priezvisko: person.priezvisko.trim()
      })),
      formValue.postava.map(postava => ({
        postava: postava.postava.trim(),
        dolezitost: postava.dolezitost,
        herec: {
          id: postava.herec.id ?? 0,
          krstneMeno: postava.herec.krstneMeno.trim(),
          stredneMeno: postava.herec.stredneMeno.trim(),
          priezvisko: postava.herec.priezvisko.trim()
        }
      })),
      rankingMap,
      formValue.id
    );
  }

  private createEmptyFilm(): FilmFormModel {
    return {
      nazov: '',
      slovenskyNazov: '',
      imdbID: '',
      rok: '',
      rankings: [
        { name: 'AFI 1998', value: '' },
        { name: 'AFI 2007', value: '' }
      ],
      reziser: [this.createEmptyPerson()],
      postava: [this.createEmptyPostava()]
    };
  }

  private createEmptyPerson(): PersonFormModel {
    return {
      id: 0,
      krstneMeno: '',
      stredneMeno: '',
      priezvisko: ''
    };
  }

  private createEmptyPostava(): PostavaFormModel {
    return {
      postava: '',
      dolezitost: 'hlavn\u00E1 postava',
      herec: this.createEmptyPerson()
    };
  }

  private createEmptyRanking(): RankingFormModel {
    return {
      name: '',
      value: ''
    };
  }

  private findDuplicateBy<T>(items: T[], getLabel: (item: T) => string) {
    const seen = new Set<string>();
    for (const item of items) {
      const label = getLabel(item).trim();
      if (!label) {
        continue;
      }
      const normalized = label.toLocaleLowerCase();
      if (seen.has(normalized)) {
        return label;
      }
      seen.add(normalized);
    }
    return '';
  }

  private personLabel(person: PersonFormModel) {
    return [person.krstneMeno, person.stredneMeno, person.priezvisko]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
