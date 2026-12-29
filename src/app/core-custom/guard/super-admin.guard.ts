import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { KeycloakService } from 'keycloak-angular';

/** Réserve une route au rôle Super-Admin (le backend refait le contrôle de son côté). */
@Injectable({
  providedIn: 'root'
})
export class SuperAdminGuard implements CanActivate {

  constructor(private keycloak: KeycloakService, private router: Router) { }

  canActivate(): boolean | UrlTree {
    return this.keycloak.getUserRoles().includes('Super-Admin') ? true : this.router.parseUrl('/');
  }
}
