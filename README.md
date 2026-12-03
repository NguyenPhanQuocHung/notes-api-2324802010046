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

## Kiểm thử tự động và CI bằng GitHub Actions

`npm test` chạy cả kiểm thử API cơ bản và kiểm thử CRUD với dữ liệu giả; không
cần MongoDB hay Supabase. Workflow tại `.github/workflows/ci.yml` tự chạy trên
push vào `main` và trên pull request: cài Node.js 22, chạy `npm ci`, `npm test`
và kiểm tra các lỗ hổng mức critical trở lên trong dependency production.
Quyền của workflow được giới hạn ở `contents: read`.

Sau khi push nhánh lên GitHub, mở **Actions → CI** để xem kết quả. Có thể kiểm
tra workflow phát hiện lỗi bằng cách tạm sửa một assertion trong nhánh thử
nghiệm, push và xác nhận job `npm test` thất bại; sau đó hoàn tác assertion và
push lại. Không đưa secrets vào file workflow hoặc log.

## Phần B – PaaS trên Render

Render chạy ứng dụng Express dạng Web Service lâu dài, không gọi function
serverless cho từng request. `src/server.js` kết nối MongoDB rồi lắng nghe
cổng do Render cấp qua `PORT`; không cần `api/index.js` hay cấu hình rewrite.

1. Đăng nhập Render, chọn **New → Web Service**, kết nối repository GitHub.
2. Chọn nhánh cần deploy (ví dụ `main`), Runtime **Node**, Build Command
   `npm ci`, Start Command `npm start`. Chọn region gần MongoDB Atlas nếu có thể.
3. Trong **Environment**, tạo các biến `MONGODB_URI`, `SUPABASE_URL`,
   `SUPABASE_SERVICE_KEY`, `JWT_SECRET` với giá trị thật. Không nhập các giá trị
   vào source code, workflow, hoặc commit `.env`. Dùng JWT secret riêng, ngẫu
   nhiên và đủ dài; chỉ cấp quyền cần thiết cho database/service.
4. Bấm **Create Web Service**. Theo dõi build/deploy trong **Events** và lỗi
   runtime trong **Logs**. Bật auto-deploy cho nhánh đã chọn nếu muốn mỗi lần
   push tự triển khai. Thay đổi Environment thường cần restart/redeploy service.
5. Ghi lại URL `https://<ten-service>.onrender.com`. Dùng URL này cho các phép
   thử API bên dưới; không dùng URL dashboard Render.

`npm start` và `npm test` chạy trên máy local; xác nhận ứng dụng đọc `PORT` do
Render cung cấp. Các biến backend phải đặt trong Environment của Render. Không
đưa `SUPABASE_SERVICE_KEY` hoặc `JWT_SECRET` vào biến public phía client.

### Kiểm tra API đã deploy

```sh
URL=https://<ten-service>.onrender.com
curl -i "$URL/"
curl -i "$URL/notes"
```

Mong đợi `/` trả `200` và `/notes` không có token trả `401`. Đăng ký user thử
qua `POST /auth/register`; nếu email đã đăng ký thì `409` là bình thường. Sau
đó đăng nhập qua `POST /auth/login` để lấy token. Các endpoint auth chỉ là
`POST /auth/register` và `POST /auth/login`; `GET /auth` hoặc `GET /auth/login`
không tồn tại và trả `404`.

```sh
URL=https://<ten-service>.onrender.com
EMAIL=sv1@example.test
PASSWORD=matkhau123

curl -i -X POST "$URL/auth/register" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"

TOKEN=$(curl -fsS -X POST "$URL/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" \
  | node -p "JSON.parse(require('fs').readFileSync(0, 'utf8')).token")
test -n "$TOKEN" && echo "Đăng nhập thành công"

# Tạo ghi chú, đọc danh sách, sửa và xóa; ghi lại _id trong response tạo.
curl -i -X POST "$URL/notes" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Ghi chú Render","content":"Kiểm tra CRUD","tags":["cloud"]}'
curl -i "$URL/notes?tag=cloud" -H "Authorization: Bearer $TOKEN"
curl -i -X PUT "$URL/notes/<id>" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Đã cập nhật","content":"Kiểm tra CRUD","tags":["cloud"]}'
curl -i -X DELETE "$URL/notes/<id>" -H "Authorization: Bearer $TOKEN"
```

Thay `<id>` bằng `_id` của ghi chú vừa tạo. Cả `POST`, `PUT`, `DELETE` và
upload đều cần `Authorization: Bearer $TOKEN`; thiếu token thì API trả `401`.
Để thử upload, dùng ghi chú còn tồn tại do chính user đó tạo, trường multipart
tên `file`, và tệp không quá 2 MB:

```sh
curl -i -X POST "$URL/notes/<id>/attachment" \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./myfile.txt'
```

Trong Supabase phải có bucket `attachments`. Bật Public bucket nếu cần mở trực
tiếp URL `attachmentUrl`; chỉ bật public khi phù hợp yêu cầu dữ liệu. `500
fetch failed` khi upload: kiểm tra log Render, `SUPABASE_URL` dạng
`https://<project-ref>.supabase.co`, `SUPABASE_SERVICE_KEY` server-side, trạng
thái project Supabase, bucket, quyền của key, token sở hữu note và kích thước
tệp. Không gửi hoặc ghi các giá trị secret vào log/chat.

`404` với `/auth/...`: kiểm tra URL service, method và path chính xác; login là
`POST /auth/login`, không phải GET. Nếu POST đúng vẫn 404, kiểm tra Render đã
deploy đúng repo/branch và deploy mới nhất thành công. Nếu `/notes` trả 401,
đó là phản hồi đúng khi chưa gửi token. Nếu `npm test` hoặc Actions lỗi, chạy
từ repo bằng `npm ci && npm test`; `supertest` cần có trong `devDependencies`
và `package-lock.json`.

### Đo độ trễ Render

Nếu gói Render đang dùng spin down service sau thời gian idle, chờ khoảng 15
phút không gửi request rồi đo. Tính năng và thời gian spin down tùy gói, nên
ghi lại loại gói cùng trạng thái service:

```sh
URL=https://<ten-service>.onrender.com
for i in 1 2 3 4 5; do
  curl -sS -o /dev/null -w 'HTTP %{http_code} total=%{time_total}s\n' "$URL/"
done
```

Ghi đủ năm kết quả, thời điểm và vị trí máy chạy `curl`. Request đầu sau idle
là mẫu cold-start gần đúng; bốn lần tiếp theo thường là warm, không phải năm
mẫu cold độc lập. Thời gian `curl` gồm cả mạng/DNS/TLS. Dùng cùng client và
endpoint `/` để so sánh Render với Azure VM.

## Phần C – IaaS trên Azure for Students (tùy chọn)

Chỉ làm nếu subscription Azure for Students đã kích hoạt. Nhóm chưa có tài
khoản có thể ghép với nhóm có tài khoản. Kiểm tra credit/ngân sách trước khi
tạo tài nguyên.

1. Đẩy image phiên bản mới lên GHCR theo hướng dẫn bài 2, tag `1.1`.
2. Azure Portal → **Virtual machines → Create**. Tạo resource group riêng
   `rg-cloudlab-<MSSV>`, chọn Ubuntu Server 24.04 LTS và size B1s, xác thực bằng
   SSH key. Mở SSH (22) giới hạn theo IP của nhóm nếu có thể và HTTP (80).
3. SSH vào VM rồi cài Docker:

```sh
sudo apt-get update
sudo apt-get install -y docker.io
```

Tạo file môi trường ngay trên VM bằng editor; không gõ secret trực tiếp trong
lệnh hoặc commit vào repo:

```sh
nano app.env
chmod 600 app.env
```

Điền `MONGODB_URI`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `JWT_SECRET` vào
file. Chạy image đã publish (thay placeholder bằng GHCR user/repo đúng):

```sh
sudo docker run -d --name notes -p 80:3000 --restart unless-stopped \
  --env-file app.env ghcr.io/<user>/notes-api:1.1
```

Nếu GHCR private, đăng nhập bằng token chỉ có quyền `read:packages`; không ghi
token vào tài liệu/repo. Thử `http://<IP-cong-khai>/` và đo năm request bằng
cùng lệnh curl. Sau khi đo xong, xóa resource group và `app.env` để tránh phát
sinh chi phí hoặc để lại secrets.

## Phần D – So sánh mô hình và trách nhiệm

### Ma trận trách nhiệm

Điền NCC (nhà cung cấp) hoặc Nhóm. Với các lớp được chia sẻ trách nhiệm, ghi
chú rõ phần nào do mỗi bên thực hiện:

| Lớp | Azure VM (IaaS) | Render Web Service (PaaS) | MongoDB Atlas (DBaaS) | GitHub (SaaS) |
| --- | --- | --- | --- | --- |
| Phần cứng, mạng vật lý | NCC | NCC | NCC | NCC |
| Ảo hóa | NCC | NCC | NCC | NCC |
| Hệ điều hành, vá lỗi | Nhóm | NCC | NCC | NCC |
| Runtime (Node.js / MongoDB server) | Nhóm | NCC quản lý runtime nền; Nhóm chọn phiên bản tương thích | NCC | NCC |
| Mã ứng dụng | Nhóm | Nhóm | Nhóm đối với schema/query | Nhóm với repo/workflow |
| Dữ liệu và phân quyền truy cập | Nhóm | Nhóm | Nhóm cấu hình quyền; NCC vận hành dịch vụ DB | Nhóm cấu hình quyền repo |
| Co giãn khi tải tăng | Nhóm cấu hình/quản lý VM | Nhóm cấu hình theo tính năng/gói; NCC vận hành nền tảng | Nhóm chọn cấu hình; NCC cung cấp hạ tầng | NCC vận hành dịch vụ |

### Bảng phép đo

Đo cùng endpoint `GET /`, từ cùng máy/mạng, ghi thời gian bằng giây. Điền số
liệu thật của nhóm; không thay bằng số ước lượng. Với năm mẫu sau thời gian
idle, ghi mẫu đầu là cold gần đúng và tính trung bình bốn mẫu sau.

| Tiêu chí | Render | Azure VM |
| --- | --- | --- |
| Số bước thao tác đến khi API chạy | Ghi số bước thực tế | Ghi số bước thực tế |
| Độ trễ lần gọi đầu (s) | Ghi kết quả | Ghi kết quả |
| Trung bình 4 lần gọi sau (s) | Ghi kết quả | Ghi kết quả |
| Ai cập nhật Node.js khi có bản vá? | Xác nhận theo cấu hình runtime/gói | Nhóm cập nhật image/Node và vá VM |
| Chi phí tháng/ước tính tháng | Ghi dashboard/gói và hạn mức hiện tại | Ghi Azure Cost Analysis/ước tính |

Render free service có thể spin down sau idle và phát sinh cold start; gói
always-on thường giảm hiện tượng đó nhưng có chi phí. Ghi chính xác gói, credit
hoặc hạn mức miễn phí tại thời điểm đo. Không kết luận chi phí bằng 0 nếu có
phí database, storage, bandwidth hoặc vượt hạn mức.

### Trả lời câu hỏi phản biện

**Cửa hàng nhỏ ở Thủ Dầu Một, truy cập thấp và tập trung giờ trưa/tối:** Render
PaaS phù hợp nếu ưu tiên ít vận hành và chấp nhận độ trễ khởi động sau idle.
Đối chiếu cold-start đo được với yêu cầu phản hồi của cửa hàng. Nếu cold-start
không chấp nhận được, cân nhắc gói luôn hoạt động và so tổng chi phí tháng với
VM Azure. Chỉ chọn Azure IaaS nếu nhóm sẵn sàng tự vá OS, quản lý firewall,
Docker, giám sát và tính chi phí chạy liên tục. Kết luận cuối phải dẫn số đo
và chi phí thực tế nhóm đã ghi, không bịa số.

**Vì sao giữ biến `ready` ngoài hàm xử lý serverless?** Một instance có thể xử
lý nhiều request; giữ Promise ngoài handler cho phép request dùng chung kết
nối đã mở thay vì kết nối MongoDB mới mỗi lần. Mở kết nối trên từng request
tăng độ trễ và có thể nhanh chóng chạm giới hạn kết nối Atlas. Render chạy
server lâu dài nên cách khởi tạo kết nối phù hợp của repo là kết nối một lần
trong `src/server.js` trước khi lắng nghe request.

**GitHub chỉ là SaaS?** Không. Giao diện GitHub là SaaS, trong khi Actions cung
cấp nền tảng CI/CD và Codespaces cung cấp môi trường phát triển được quản lý,
có đặc điểm PaaS. Ranh giới mô hình có thể chồng lấn; phân loại dựa trên dịch
vụ cụ thể và phần trách nhiệm người dùng phải quản lý.

### Checklist nộp bài

- [ ] GitHub Actions có lần chạy đỏ do assertion sai và lần chạy xanh mới nhất sau khi sửa.
- [ ] API Render đăng ký, đăng nhập, CRUD và upload tệp thành công.
- [ ] Ghi đủ năm thời gian phản hồi sau idle; điền bảng trách nhiệm và bảng số liệu.
- [ ] Đề xuất mô hình cho cửa hàng có lập luận dựa trên số liệu và chi phí.
- [ ] (Tùy chọn Azure) Đã xóa resource group sau khi đo.

Sản phẩm nộp: URL API Render, link tab Actions, hai bảng Phần D và kết luận lựa
chọn mô hình.
