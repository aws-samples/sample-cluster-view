export async function signOutRedirect() {
    Object.keys(sessionStorage)
        .filter(key => key.startsWith('oidc.'))
        .forEach(key => sessionStorage.removeItem(key));

    window.location.replace(
        `${process.env.REACT_APP_COGNITO_DOMAIN}/logout`
        + `?client_id=${process.env.REACT_APP_USER_POOL_CLIENT_ID}`
        + `&logout_uri=${encodeURIComponent(window.location.origin)}`
    );
}