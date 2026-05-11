import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable } from 'rxjs';
import { Film } from '../entities/film';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../environments/environment';
import { UsersService } from './users-service';
import { Person } from '../entities/person';
import { Postava } from '../entities/postava';

// @Injectable({
//   providedIn: 'root',
// })
@Injectable() // nepiseme providedIn, vytvori sa nova service pre kazdy Films komponent, vdaka jeho providers sekcii
export class FilmsService {
  http = inject(HttpClient);
  usersService = inject(UsersService);
  url = environment.restServerUrl;

  get token() {
    return this.usersService.token;
  }

  getTokenHeader(): {[header:string]: string} | undefined {
    if (this.token) {
      return {'X-Auth-Token': this.token};
    }
    return undefined;
  }

  getFilms(orderBy?:string, descending?: boolean, indexFrom?: number, indexTo?: number, search?: string): Observable<FilmsResponse> {
    let httpParams: HttpParams = new HttpParams();
    if (orderBy) httpParams = httpParams.set('orderBy', orderBy);
    if (descending) httpParams = httpParams.set('descending', descending);
    if (! Number.isNaN(Number(indexFrom))) httpParams = httpParams.set('indexFrom', indexFrom!);
    if (indexTo) httpParams = httpParams.set('indexTo', indexTo);
    if (search) httpParams = httpParams.set('search', search);
    const options = { params: httpParams };
    return this.http.get<FilmsResponse>(this.url + 'films', options);
  }

  getFilm(id: number): Observable<Film> {
    return this.http.get<Film>(`${this.url}films/${id}`, {
      headers: this.getTokenHeader()
    }).pipe(
      map(jsonFilm => this.mapFilm(jsonFilm)),
      catchError(error => this.usersService.processError(error))
    );
  }

  saveFilm(film: Film): Observable<Film> {
    return this.http.post<Film>(`${this.url}films`, film, {
      headers: this.getTokenHeader()
    }).pipe(
      map(jsonFilm => this.mapFilm(jsonFilm)),
      catchError(error => this.usersService.processError(error))
    );
  }

  private mapFilm(jsonFilm: Film): Film {
    return new Film(
      jsonFilm.nazov,
      Number(jsonFilm.rok),
      jsonFilm.slovenskyNazov ?? '',
      jsonFilm.imdbID ?? '',
      (jsonFilm.reziser ?? []).map(person => this.mapPerson(person)),
      (jsonFilm.postava ?? []).map(postava => this.mapPostava(postava)),
      jsonFilm.poradieVRebricku ?? {},
      jsonFilm.id
    );
  }

  private mapPerson(jsonPerson?: Person): Person {
    return new Person(
      Number(jsonPerson?.id ?? 0),
      jsonPerson?.krstneMeno ?? '',
      jsonPerson?.stredneMeno ?? '',
      jsonPerson?.priezvisko ?? ''
    );
  }

  private mapPostava(jsonPostava?: Postava): Postava {
    return new Postava(
      jsonPostava?.postava ?? '',
      jsonPostava?.dolezitost ?? 'hlavn\u00E1 postava',
      this.mapPerson(jsonPostava?.herec)
    );
  }
}

export interface FilmsResponse {
  items: Film[],
  totalCount: number
}

export class FilmsQuery {
  constructor(
    public orderBy?:string,
    public descending?: boolean,
    public indexFrom?: number,
    public indexTo?: number,
    public search?: string
  ){}
}
