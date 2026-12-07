# Android integration snippets

These are starter source files, **not** a complete Android/Gradle project. They have not been compiled with an Android SDK. Create the Empty Activity project described in `../ANDROID-HANDOFF.md`, resolve compatible Retrofit/OkHttp/Gson dependencies, then copy the Kotlin files into `app/src/main/java/com/examprep/android/data/remote/` (or adjust their packages).

Use one `ApiClient` instance in the application dependency container. Its `SessionCookieJar` is intentionally memory-only. The starter covers initial client integration; `../android-openapi.json` specifies the complete endpoint inventory, including all Admin/taxonomy endpoints.

Network configuration files are arranged by Android source set:

- Copy `src/main/res/xml/network_security_config.xml` into the generated project's matching path.
- Copy `src/debug/res/xml/network_security_config.xml` into its matching debug path. Debug permits HTTP only to `10.0.2.2` and `127.0.0.1`; add an exact development LAN IP only if needed.
- Add `android.permission.INTERNET` to the main manifest and `android:networkSecurityConfig="@xml/network_security_config"` to its existing `<application>`. Preserve the generated Activity/theme declarations.

Create a debug client with `ApiClient("http://10.0.2.2:5000/api/")`. A release build must supply the real HTTPS base URL. Do not ship a placeholder production hostname or a localhost endpoint as the release URL.

Retrofit methods return `Response<T>` intentionally: repositories must inspect HTTP 401/403/428/429 and error JSON, and must handle HTTP 204 without expecting JSON. Do not mistake an HTTP error for a successful parsed response.

The upload method accepts one file part and six text parts. Obtain a `content://` document with the system picker and stream/copy it with a 25 MiB bound. Do not call `uri.path` and assume it is a normal file path. Use a bounded repeatable cached upload body for explicit user-initiated retries.

Basic repository sequence:

```kotlin
val client = ApiClient("http://10.0.2.2:5000/api/")
val response = client.api.login(LoginRequest(email, password))
if (response.isSuccessful) {
    val user = requireNotNull(response.body()?.user)
    // Publish user to the ViewModel, then request the library through client.api.
} else {
    // Parse {message} from errorBody safely and show it; do not retry in a loop.
}
```

When an Admin mutation returns 428, obtain a password from a UI dialog, call `reauthenticate`, then retry that original operation at most once after success. The cookie jar automatically receives the updated confirmation cookie. Do not store the password or perform a nested blocking network call inside an OkHttp interceptor.

For a successful logout (204), call `client.cookies.clear()` and remove user-specific state. For file downloads, use `@Streaming`, inspect status, and write/close `ResponseBody` on a suitable dispatcher. External browser apps do not inherit these cookies.
