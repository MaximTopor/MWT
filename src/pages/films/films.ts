import { AfterViewInit, Component, computed, inject, OnInit, signal, viewChild } from '@angular/core';
import { MaterialModule } from '../../modules/material-module';
import { Film } from '../../entities/film';
import { FilmsQuery, FilmsService } from '../../services/films-service';
import { UsersService } from '../../services/users-service';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatSort, Sort } from '@angular/material/sort';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-films',
  imports: [MaterialModule, MatProgressSpinnerModule, RouterLink],
  templateUrl: './films.html',
  styleUrl: './films.scss',
  providers:[FilmsService]
})
export default class Films implements OnInit, AfterViewInit {
  usersService = inject(UsersService);
  filmsService = inject(FilmsService);

  expandedFilm?: Film;

  paginator = viewChild.required<MatPaginator>(MatPaginator);
  sorter = viewChild.required<MatSort>(MatSort);
  loggedUser = this.usersService.loggedUser;

  columns = computed(() => this.loggedUser()
    ? ['id', 'nazov', 'slovenskyNazov', 'rok', 'afi1998', 'afi2007', 'actions', 'expand']
    : ['id', 'nazov', 'rok']
  );

  orderBy = signal<string | undefined>(undefined);
  descending = signal<boolean | undefined>(undefined);
  indexFrom = signal<number | undefined>(0);
  indexTo = signal<number | undefined>(5);
  search = signal<string | undefined>(undefined);
  query = computed(() => new FilmsQuery(
    this.orderBy(),
    this.descending(),
    this.indexFrom(),
    this.indexTo(),
    this.search()
  ));

  filmsResource = rxResource({
    params: () => this.query(),
    stream: ({ params: query }) => this.filmsService.getFilms(
      query.orderBy,
      query.descending,
      query.indexFrom,
      query.indexTo,
      query.search
    )
  });
  filmsResponse = this.filmsResource.value;
  loading = this.filmsResource.isLoading;
  films = computed(() => this.filmsResponse()?.items || []);

  ngOnInit(): void {}

  ngAfterViewInit(): void {
    this.paginator().page.subscribe(pageEvent => {
      this.indexFrom.set(pageEvent.pageIndex * pageEvent.pageSize);
      this.indexTo.set((pageEvent.pageIndex + 1) * pageEvent.pageSize);
    });

    this.sorter().sortChange.subscribe(() => {});
  }

  toggle(film: Film) {
    this.expandedFilm = film === this.expandedFilm ? undefined : film;
  }

  onPageEvent(_event: PageEvent) {}

  onSortEvent(sortEvent: Sort) {
    if (sortEvent.direction === '') {
      this.orderBy.set(undefined);
      this.descending.set(undefined);
      return;
    }
    this.descending.set(sortEvent.direction === 'desc');
    let column = sortEvent.active;
    if (column === 'afi1998') column = 'poradieVRebricku.AFI 1998';
    if (column === 'afi2007') column = 'poradieVRebricku.AFI 2007';
    this.orderBy.set(column);
    this.paginator().firstPage();
  }

  onFilter(event: Event) {
    const searchValue = ((event.target as HTMLInputElement | null)?.value || '').trim().toLocaleLowerCase();
    this.search.set(searchValue);
    this.paginator().firstPage();
  }
}
