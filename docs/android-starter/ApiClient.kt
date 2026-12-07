package com.examprep.android.data.remote

import java.util.concurrent.TimeUnit
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

class ApiClient(baseUrl: String) {
    init { require(baseUrl.endsWith("/api/")) { "Expected an absolute base URL ending with /api/" } }

    val cookies = SessionCookieJar(baseUrl.toHttpUrl())
    val http = OkHttpClient.Builder()
        .cookieJar(cookies)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(120, TimeUnit.SECONDS)
        .callTimeout(180, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        // No body/cookie logging, trust-all TLS, or password/refresh interceptor.
        .build()

    val api: ExamPrepApi = Retrofit.Builder()
        .baseUrl(baseUrl)
        .client(http)
        .addConverterFactory(GsonConverterFactory.create())
        .build()
        .create(ExamPrepApi::class.java)
}
