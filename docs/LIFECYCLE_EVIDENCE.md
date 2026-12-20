# Captured lifecycle evidence (real output)

Server started with LIFECYCLE_TRACE=true; the same three calls were sent with curl to POST /api/requests.

## HTTP results
```
### A) SUCCESS
HTTP/1.1 201 Created
X-Request-Id: 2998f157-59b9-44df-a652-805b59c0c68d
{"success":true,"data":{"id":9,"title":"Ceiling fan makes noise","description":"The ceiling fan in the room makes a loud grinding noise.","categoryId":1,"building":"Block A","room":"101","priority":"M
### B) AUTHENTICATION FAILURE (no token)
HTTP/1.1 401 Unauthorized
X-Request-Id: cad9e7a7-79e2-49e0-b8f6-989cee8cb44d
{"message":"Missing or malformed Authorization header. Use: Bearer <token>","error":"Unauthorized","statusCode":401}
### C) VALIDATION FAILURE (short fields)
HTTP/1.1 400 Bad Request
X-Request-Id: b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2
{"message":["title must be between 5 and 100 characters","description must be between 20 and 1000 characters","description must be a string","categoryId must be a positive integer","categoryId must be
```

## Server log (numbered lifecycle lines + final HTTP log line)
```
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #1 MIDDLEWARE   RequestIdMiddleware: request ID created, X-Request-Id header set
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #2 GUARD        JwtAuthGuard: checking the bearer token
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #3 GUARD        JwtAuthGuard: token valid, user 2 (REQUESTER) attached
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #4 GUARD        RolesGuard: checking the @Roles() list
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #5 INTERCEPTOR  ResponseWrapperInterceptor: entry (before pipes and controller)
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #6 PIPE         ValidationPipe: validating body DTO
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #7 PIPE         ValidationPipe: body is valid
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #8 CONTROLLER   RequestsController.create: handler runs
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #9 SERVICE      RequestsService.createRequest: business rules run inside the exclusive block
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #10 INTERCEPTOR  ResponseWrapperInterceptor: return path - wrapping result
[Lifecycle] [2998f157-59b9-44df-a652-805b59c0c68d] #11 MIDDLEWARE   response finished with status 201
[HTTP] POST /api/requests 201 8.9ms requestId=2998f157-59b9-44df-a652-805b59c0c68d
[Lifecycle] [cad9e7a7-79e2-49e0-b8f6-989cee8cb44d] #1 MIDDLEWARE   RequestIdMiddleware: request ID created, X-Request-Id header set
[Lifecycle] [cad9e7a7-79e2-49e0-b8f6-989cee8cb44d] #2 GUARD        JwtAuthGuard: checking the bearer token
[Lifecycle] [cad9e7a7-79e2-49e0-b8f6-989cee8cb44d] #3 GUARD        JwtAuthGuard: no token -> 401, request stops here
[Lifecycle] [cad9e7a7-79e2-49e0-b8f6-989cee8cb44d] #4 MIDDLEWARE   response finished with status 401
[HTTP] POST /api/requests 401 3.0ms requestId=cad9e7a7-79e2-49e0-b8f6-989cee8cb44d
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #1 MIDDLEWARE   RequestIdMiddleware: request ID created, X-Request-Id header set
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #2 GUARD        JwtAuthGuard: checking the bearer token
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #3 GUARD        JwtAuthGuard: token valid, user 2 (REQUESTER) attached
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #4 GUARD        RolesGuard: checking the @Roles() list
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #5 INTERCEPTOR  ResponseWrapperInterceptor: entry (before pipes and controller)
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #6 PIPE         ValidationPipe: validating body DTO
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #7 PIPE         ValidationPipe: body rejected (400)
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #8 INTERCEPTOR  ResponseWrapperInterceptor: error path - error passes through, not wrapped
[Lifecycle] [b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2] #9 MIDDLEWARE   response finished with status 400
[HTTP] POST /api/requests 400 5.9ms requestId=b9e847c4-7dd9-4ec2-9046-c74f6b2eadf2
```
