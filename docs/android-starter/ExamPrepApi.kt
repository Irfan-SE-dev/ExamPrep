package com.examprep.android.data.remote

import com.google.gson.annotations.SerializedName
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.*

data class LoginRequest(val email: String, val password: String)
data class RegisterRequest(val name: String, val email: String, val password: String)
data class PasswordRequest(val password: String)
data class EmailRequest(val email: String)
data class TokenRequest(val token: String)
data class ResetRequest(val token: String, val password: String)
data class ChangePasswordRequest(val currentPassword: String, val password: String)
data class ProfileRequest(val name: String)
data class RatingRequest(val stars: Int)
data class FeedbackRequest(val kind: String, val reason: String = "")
data class ReviewRequest(val status: String, val reason: String? = null)
data class UserDto(val id: String, val name: String, val email: String, val role: String,
                   val suspended: Boolean, val emailVerified: Boolean)
data class AuthResponse(val user: UserDto?, val verificationRequired: Boolean?, val message: String?)
data class UserResponse(val user: UserDto)
data class MessageResponse(val message: String)
data class HealthResponse(val status: String)
data class CloDto(@SerializedName("_id") val id: String, val code: String, val description: String)
data class SubjectDto(@SerializedName("_id") val id: String, val code: String, val name: String, val clos: List<CloDto>)
data class SubjectsResponse(val subjects: List<SubjectDto>)
data class PersonRef(@SerializedName("_id") val id: String, val name: String)
data class ResourceDto(
    @SerializedName("_id") val id: String,
    val title: String,
    val description: String?, val category: String?, val language: String?,
    val recommended: Boolean?, val subject: SubjectDto?, val clo: String?, val cloInfo: CloDto?,
    val uploader: PersonRef?, val originalName: String?, val mimeType: String?, val size: Long?,
    val status: String, val rejectionReason: String?, val createdAt: String?, val updatedAt: String?,
    val averageRating: Double?, val ratingCount: Int?, val myRating: Int?,
    val myFeedback: String?, val helpfulCount: Int?
)
data class ResourceResponse(val resource: ResourceDto)
data class ResourcePage(val resources: List<ResourceDto>, val total: Int, val page: Int, val pages: Int)
data class NotificationDto(@SerializedName("_id") val id: String, val message: String,
                           val resource: String?, val read: Boolean, val createdAt: String?)
data class NotificationsResponse(val notifications: List<NotificationDto>, val unread: Int)
data class NotificationResponse(val notification: NotificationDto)

/** Core integration surface. Full Admin/taxonomy contracts are in android-openapi.json. */
interface ExamPrepApi {
    @GET("health") suspend fun health(): Response<HealthResponse>
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): Response<UserResponse>
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): Response<AuthResponse>
    @GET("auth/me") suspend fun me(): Response<UserResponse>
    @POST("auth/logout") suspend fun logout(): Response<Unit>
    @POST("auth/reauthenticate") suspend fun reauthenticate(@Body body: PasswordRequest): Response<MessageResponse>
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailRequest): Response<MessageResponse>
    @POST("auth/resend-verification") suspend fun resendVerification(@Body body: EmailRequest): Response<MessageResponse>
    @POST("auth/reset-password") suspend fun resetPassword(@Body body: ResetRequest): Response<MessageResponse>
    @POST("auth/verify-email") suspend fun verifyEmail(@Body body: TokenRequest): Response<MessageResponse>
    @PATCH("auth/profile") suspend fun updateProfile(@Body body: ProfileRequest): Response<UserResponse>
    @POST("auth/change-password") suspend fun changePassword(@Body body: ChangePasswordRequest): Response<MessageResponse>
    @GET("auth/notifications") suspend fun notifications(): Response<NotificationsResponse>
    @PATCH("auth/notifications/{id}/read") suspend fun markRead(@Path("id") id: String): Response<NotificationResponse>
    @GET("subjects") suspend fun subjects(): Response<SubjectsResponse>
    @GET("resources") suspend fun resources(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @GET("resources/mine") suspend fun myUploads(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @GET("resources/{id}") suspend fun resource(@Path("id") id: String): Response<ResourceResponse>
    @PUT("resources/{id}/rating") suspend fun rate(@Path("id") id: String, @Body body: RatingRequest): Response<ResourceResponse>
    @PUT("resources/{id}/feedback") suspend fun feedback(@Path("id") id: String, @Body body: FeedbackRequest): Response<MessageResponse>
    @Streaming @GET("resources/{id}/file")
    suspend fun file(@Path("id") id: String, @Query("download") download: String? = null): Response<ResponseBody>

    @Multipart @POST("resources")
    suspend fun upload(
        @Part("title") title: RequestBody,
        @Part("description") description: RequestBody,
        @Part("subject") subject: RequestBody,
        @Part("clo") clo: RequestBody,
        @Part("category") category: RequestBody,
        @Part("language") language: RequestBody,
        @Part file: MultipartBody.Part
    ): Response<ResourceResponse>

    @Multipart @PUT("resources/{id}/resubmit")
    suspend fun resubmit(
        @Path("id") id: String,
        @Part("title") title: RequestBody,
        @Part("description") description: RequestBody,
        @Part("subject") subject: RequestBody,
        @Part("clo") clo: RequestBody,
        @Part("category") category: RequestBody,
        @Part("language") language: RequestBody,
        @Part file: MultipartBody.Part
    ): Response<ResourceResponse>

    @GET("admin/resources") suspend fun moderation(@QueryMap filters: Map<String, String> = emptyMap()): Response<ResourcePage>
    @PATCH("admin/resources/{id}") suspend fun review(@Path("id") id: String, @Body body: ReviewRequest): Response<ResourceResponse>
}
