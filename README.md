# Notes API

## Cấu hình

Tạo `.env` từ `.env.example`, sau đó điền `MONGODB_URI`, `SUPABASE_URL`,
`SUPABASE_SERVICE_KEY` và `JWT_SECRET` bằng giá trị riêng của bạn. Dùng một
JWT secret ngẫu nhiên, dài; không commit `.env` (tệp này đã được `.gitignore`
loại trừ). Khóa service role và JWT secret chỉ dùng ở máy chủ, không đưa vào
trình duyệt.

Trong Supabase, tạo bucket tên `attachments` và bật **Public bucket** để các
liên kết `attachmentUrl` trả về từ API có thể mở trực tiếp.

```sh
npm install
npm test
npm start
```

`npm test` chạy bằng dữ liệu giả, không cần kết nối MongoDB hoặc Supabase.

## Xác thực và kiểm tra CRUD

Khi API đang chạy tại `http://localhost:3000`, đăng ký và đăng nhập để lấy
token:

```sh
curl -i -X POST http://localhost:3000/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"sv1@example.test","password":"matkhau123"}'

TOKEN=$(curl -s -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"sv1@example.test","password":"matkhau123"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token")

# Create: 201 và lưu id từ response
curl -i -X POST http://localhost:3000/notes \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Ghi chú kiểm tra","content":"Nội dung","tags":["docker"]}'

# Read danh sách: 200
curl -i 'http://localhost:3000/notes?tag=docker' \
  -H "Authorization: Bearer $TOKEN"

# Read một ghi chú: thay <id> bằng id vừa tạo, trả 200
curl -i http://localhost:3000/notes/<id> -H "Authorization: Bearer $TOKEN"

# Update: 200
curl -i -X PUT http://localhost:3000/notes/<id> \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Đã cập nhật","content":"Nội dung mới","tags":["docker"]}'

# Thiếu token: 401
curl -i http://localhost:3000/notes

# Xóa id không thuộc người dùng hoặc không tồn tại: 404; xóa id của mình: 204
curl -i -X DELETE http://localhost:3000/notes/<id> \
  -H "Authorization: Bearer $TOKEN"

# Đối tượng thay cho email: bị từ chối, không truy vấn người dùng
curl -i -X POST http://localhost:3000/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":{"$gt":""},"password":"x"}'
```

Các endpoint CRUD: `GET /notes`, `GET /notes/:id`, `POST /notes`,
`PUT /notes/:id`, `DELETE /notes/:id`. Gửi tệp ở trường multipart `file` tới
`POST /notes/:id/attachment` (tối đa 2 MB), luôn kèm Bearer token. Ghi chú chỉ
hiển thị và có thể sửa/xóa bởi người tạo nó; ghi chú của người dùng khác trả
`404`. Các endpoint `/auth` bị giới hạn 20 request mỗi 15 phút trên mỗi IP.
URL trả về trong `attachmentUrl` có thể dán vào trình duyệt; kiểm tra HTTP bằng
`curl -I '<attachmentUrl>'` (mong đợi `200`).

## So sánh truy vấn MongoDB

Với MongoDB đã cấu hình trong `.env`, tạo dữ liệu rồi chạy phép đo:

```sh
npm run seed
npm run explain
```

`seed` tạo 2.000 ghi chú mẫu có tag `docker`. Lệnh `explain` in `console.table`
với số documents đã quét, số kết quả và thời gian cho cả quét toàn bộ và truy
vấn dùng chỉ mục.

Cuối cùng, `git status --short` không liệt kê `.env`; dùng
`git check-ignore -v .env` để xác nhận Git đang bỏ qua tệp này.
